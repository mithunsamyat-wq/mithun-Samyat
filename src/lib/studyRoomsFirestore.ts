import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  STUDY_ROOM_LIMITS,
  sanitizeRoomText,
  sanitizeStudyTags,
  type ModerationDecision,
  type StudyTopicId,
} from '../utils/studyRoomRules';

function isVerifiedFirebaseSession(): { uid: string; displayName: string } | null {
  const user = auth.currentUser;
  if (!user || !user.uid || !user.emailVerified) return null;
  return {
    uid: user.uid,
    displayName: sanitizeRoomText(
      user.displayName || user.email?.split('@')[0] || 'Student',
      STUDY_ROOM_LIMITS.displayNameMax
    ),
  };
}

/**
 * Mirrors a newly created virtual study room into Firestore when the user has
 * an authenticated, email-verified Firebase session.
 */
export async function syncStudyRoomToFirestore(params: {
  id: string;
  name: string;
  topicId: StudyTopicId;
  description: string;
  aiModerationEnabled: boolean;
}): Promise<void> {
  const session = isVerifiedFirebaseSession();
  if (!session) return;
  if (!STUDY_ROOM_LIMITS.idPattern.test(params.id)) return;

  const path = `studyRooms/${params.id}`;
  try {
    await setDoc(doc(db, 'studyRooms', params.id), {
      name: sanitizeRoomText(params.name, STUDY_ROOM_LIMITS.roomNameMax),
      topicId: params.topicId,
      description: sanitizeRoomText(params.description, STUDY_ROOM_LIMITS.roomDescriptionMax),
      createdByUid: session.uid,
      createdByName: session.displayName,
      status: 'active',
      aiModerationEnabled: Boolean(params.aiModerationEnabled),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/**
 * Mirrors a shared study note to Firestore under an active study room.
 */
export async function syncStudyNoteToFirestore(params: {
  roomId: string;
  noteId: string;
  title: string;
  content: string;
  tags: string[];
  pinned: boolean;
  moderationStatus: ModerationDecision;
}): Promise<void> {
  const session = isVerifiedFirebaseSession();
  if (!session) return;
  if (
    !STUDY_ROOM_LIMITS.idPattern.test(params.roomId) ||
    !STUDY_ROOM_LIMITS.idPattern.test(params.noteId)
  ) {
    return;
  }
  const safeMod = params.moderationStatus === 'guided' ? 'guided' : 'approved';
  const path = `studyRooms/${params.roomId}/notes/${params.noteId}`;
  try {
    await setDoc(doc(db, 'studyRooms', params.roomId, 'notes', params.noteId), {
      roomId: params.roomId,
      authorUid: session.uid,
      authorName: session.displayName,
      title: sanitizeRoomText(params.title, STUDY_ROOM_LIMITS.noteTitleMax),
      content: sanitizeRoomText(params.content, STUDY_ROOM_LIMITS.noteContentMax),
      tags: sanitizeStudyTags(params.tags),
      pinned: Boolean(params.pinned),
      moderationStatus: safeMod,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/**
 * Mirrors a newly posted doubt into Firestore under an active study room.
 */
export async function syncStudyDoubtToFirestore(params: {
  roomId: string;
  doubtId: string;
  title: string;
  details: string;
  moderationStatus: ModerationDecision;
}): Promise<void> {
  const session = isVerifiedFirebaseSession();
  if (!session) return;
  if (
    !STUDY_ROOM_LIMITS.idPattern.test(params.roomId) ||
    !STUDY_ROOM_LIMITS.idPattern.test(params.doubtId)
  ) {
    return;
  }
  const safeMod = params.moderationStatus === 'guided' ? 'guided' : 'approved';
  const path = `studyRooms/${params.roomId}/doubts/${params.doubtId}`;
  try {
    await setDoc(doc(db, 'studyRooms', params.roomId, 'doubts', params.doubtId), {
      roomId: params.roomId,
      authorUid: session.uid,
      authorName: session.displayName,
      title: sanitizeRoomText(params.title, STUDY_ROOM_LIMITS.doubtTitleMax),
      details: sanitizeRoomText(params.details, STUDY_ROOM_LIMITS.doubtDetailsMax),
      status: 'open',
      moderationStatus: safeMod,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/**
 * Bounded live Firestore subscription for active rooms (only attached when user is signed in).
 */
export function subscribeActiveStudyRoomsFromFirestore(
  onCount: (count: number) => void
): Unsubscribe {
  if (!auth.currentUser?.uid) {
    return () => undefined;
  }
  const path = 'studyRooms';
  const liveQuery = query(
    collection(db, path),
    where('status', '==', 'active'),
    limit(50)
  );
  return onSnapshot(
    liveQuery,
    (snapshot) => {
      onCount(snapshot.size);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}
