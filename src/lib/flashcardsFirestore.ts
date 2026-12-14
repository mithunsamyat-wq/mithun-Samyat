import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  FLASHCARD_LIMITS,
  sanitizeFlashcardText,
  type FlashcardDeck,
  type FlashcardSourceType,
  type StudyFlashcard,
} from '../utils/flashcardRules';
import { getTutorSubjectById, type TutorSubjectId } from '../utils/aiTutoringRules';

function getVerifiedUid(): string | null {
  const user = auth.currentUser;
  if (!user || !user.uid || !user.emailVerified) return null;
  return user.uid;
}

export async function saveFlashcardDeckToFirestore(
  deck: FlashcardDeck,
  options?: { isUpdate?: boolean }
): Promise<void> {
  const uid = getVerifiedUid();
  if (!uid || !FLASHCARD_LIMITS.idPattern.test(deck.id)) return;

  const cardsJson = JSON.stringify(deck.cards).slice(0, FLASHCARD_LIMITS.cardsJsonMax);
  const title = sanitizeFlashcardText(deck.title, FLASHCARD_LIMITS.deckTitleMax) || 'Study Flashcards';
  const cardCount = Math.max(1, Math.min(FLASHCARD_LIMITS.maxCardsPerDeck, deck.cards.length));
  const path = `flashcardDecks/${deck.id}`;
  const docRef = doc(db, 'flashcardDecks', deck.id);

  try {
    if (options?.isUpdate) {
      await updateDoc(docRef, {
        title,
        cardCount,
        cardsJson,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        userId: uid,
        title,
        subjectId: deck.subjectId,
        sourceType: deck.sourceType,
        sourceLabel:
          sanitizeFlashcardText(deck.sourceLabel, FLASHCARD_LIMITS.sourceLabelMax) || 'AI Tutoring',
        cardCount,
        cardsJson,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, options?.isUpdate ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function loadFlashcardDecksFromFirestore(): Promise<FlashcardDeck[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];

  const path = 'flashcardDecks';
  try {
    const q = query(collection(db, path), where('userId', '==', uid), limit(30));
    const snap = await getDocs(q);
    const decks: FlashcardDeck[] = [];
    snap.forEach((docSnap) => {
      const data = docSnap.data();
      try {
        const parsedCards = JSON.parse(String(data.cardsJson || '[]')) as StudyFlashcard[];
        if (!Array.isArray(parsedCards) || parsedCards.length === 0) return;
        const subject = getTutorSubjectById(String(data.subjectId || 'mathematics'));
        decks.push({
          id: docSnap.id,
          title: String(data.title || 'Study Flashcards'),
          subjectId: subject.id as TutorSubjectId,
          subjectName: subject.name,
          sourceType: (data.sourceType as FlashcardSourceType) || 'tutor-session',
          sourceLabel: String(data.sourceLabel || 'AI Tutoring'),
          cards: parsedCards,
          createdAt:
            typeof data.createdAt?.toDate === 'function'
              ? data.createdAt.toDate().toISOString()
              : new Date().toISOString(),
          updatedAt:
            typeof data.updatedAt?.toDate === 'function'
              ? data.updatedAt.toDate().toISOString()
              : new Date().toISOString(),
        });
      } catch {
        // skip malformed deck docs
      }
    });
    return decks.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteFlashcardDeckFromFirestore(deckId: string): Promise<void> {
  const uid = getVerifiedUid();
  if (!uid || !FLASHCARD_LIMITS.idPattern.test(deckId)) return;
  const path = `flashcardDecks/${deckId}`;
  try {
    await deleteDoc(doc(db, 'flashcardDecks', deckId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
