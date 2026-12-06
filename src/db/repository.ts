import { desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  actionApplications,
  aiMemoryItems,
  aiUsageLogs,
  communities,
  connections,
  innovationProjects,
  knowledgeResources,
  marketplaceListings,
  mentorships,
  messages,
  moderationReports,
  notifications,
  opportunities,
  serviceOrders,
  skillExchanges,
  users,
} from './schema.ts';
import { ADMIN_EMAIL, GUEST_WORKSPACE_UID } from '../middleware/auth.ts';

let seedPromise: Promise<void> | null = null;

async function runIdempotentSeed() {
  try {
    const existing = await db.select({ uid: users.uid }).from(users).limit(1);
    if (existing.length > 0) return;

    await db
      .insert(users)
      .values([
        {
          uid: GUEST_WORKSPACE_UID,
          email: 'explorer@olymgate.org',
          fullName: 'Aarav Sharma',
          username: 'aarav_olymgate',
          role: 'student',
          ageTier: 'adult_18_plus',
          guardianConsentVerified: true,
          bio: 'Computer science undergraduate exploring applied AI systems, open research, and renewable hardware.',
          country: 'Singapore',
          learningLevel: 'intermediate',
          interests: ['Artificial Intelligence', 'Systems Engineering', 'Clean Energy', 'Economics'],
          skillsToTeach: ['Python', 'TypeScript', 'Calculus'],
          skillsToLearn: ['Graphic Design', 'Embedded Rust', 'Academic Writing'],
          themePreset: 'olymgate-navy',
          isVerified: true,
          allowDirectMessages: true,
          reputationPoints: 420,
        },
        {
          uid: 'seed-maya-lin',
          email: 'maya.lin@olymgate.org',
          fullName: 'Maya Lin',
          username: 'maya_designs',
          role: 'skill_provider',
          ageTier: 'adult_18_plus',
          guardianConsentVerified: true,
          bio: 'Product designer and visual storyteller trading design systems mentoring for Python automation.',
          country: 'United Kingdom',
          learningLevel: 'intermediate',
          interests: ['Design Systems', 'Artificial Intelligence', 'EdTech', 'Typography'],
          skillsToTeach: ['Graphic Design', 'Figma Systems', 'Pitch Decks'],
          skillsToLearn: ['Python', 'Data Visualization'],
          isVerified: true,
          allowDirectMessages: true,
          reputationPoints: 615,
        },
        {
          uid: 'seed-dr-okonkwo',
          email: 'c.okonkwo@olymgate.org',
          fullName: 'Dr. Chinedu Okonkwo',
          username: 'dr_okonkwo',
          role: 'mentor',
          ageTier: 'adult_18_plus',
          guardianConsentVerified: true,
          bio: 'Principal ML Systems Researcher advising early-career engineers on fellowships and reproducible research.',
          country: 'Germany',
          learningLevel: 'advanced',
          interests: ['Machine Learning', 'Distributed Systems', 'Open Science'],
          skillsToTeach: ['Research Methodology', 'Distributed ML', 'Fellowship Reviews'],
          skillsToLearn: ['Biotech Instrumentation'],
          isVerified: true,
          allowDirectMessages: true,
          reputationPoints: 1240,
        },
        {
          uid: 'seed-sofia-mendez',
          email: 'sofia.m@olymgate.org',
          fullName: 'Sofia Mendez',
          username: 'sofia_circuits',
          role: 'student',
          ageTier: 'minor_13_to_17',
          guardianEmail: 'parent.mendez@example.org',
          guardianConsentVerified: true,
          bio: 'High school robotics builder preparing for international science olympiads.',
          country: 'Mexico',
          learningLevel: 'beginner',
          interests: ['Robotics', 'Physics', 'Clean Energy'],
          skillsToTeach: ['Arduino Prototyping', 'Spanish'],
          skillsToLearn: ['Python', 'PCB Layout'],
          isVerified: false,
          allowDirectMessages: true,
          reputationPoints: 280,
        },
        {
          uid: 'seed-kenji-sato',
          email: 'kenji.sato@olymgate.org',
          fullName: 'Kenji Sato',
          username: 'kenji_rust',
          role: 'expert',
          ageTier: 'adult_18_plus',
          guardianConsentVerified: true,
          bio: 'Firmware architect building open-source telemetry sensors for coastal hydrology labs.',
          country: 'Japan',
          learningLevel: 'advanced',
          interests: ['Embedded Rust', 'Hardware', 'Climate Tech'],
          skillsToTeach: ['Embedded Rust', 'PCB Design', 'C++'],
          skillsToLearn: ['Economics', 'TypeScript'],
          isVerified: true,
          allowDirectMessages: true,
          reputationPoints: 890,
        },
      ])
      .onConflictDoNothing();

    await db.insert(aiMemoryItems).values([
      {
        userUid: GUEST_WORKSPACE_UID,
        category: 'learning_goal',
        content: 'Master distributed systems fundamentals and linear algebra before Fall 2026 fellowships.',
      },
      {
        userUid: GUEST_WORKSPACE_UID,
        category: 'subject',
        content: 'Preferred explanation depth: Intermediate with worked mathematical examples.',
      },
      {
        userUid: GUEST_WORKSPACE_UID,
        category: 'project',
        content: 'Building a low-cost solar microgrid telemetry controller in the Innovation Lab.',
      },
    ]);

    await db.insert(communities).values([
      {
        name: 'Applied AI & Systems Builders',
        category: 'Technology & AI',
        description: 'Peer paper reading, open-source architecture critiques, and reproducible benchmarks.',
        agePolicy: 'all_ages',
        memberCount: 1248,
        creatorUid: 'seed-dr-okonkwo',
      },
      {
        name: 'Global Olympiad & Youth STEM Space',
        category: 'Youth Learning',
        description: 'Moderated study rooms for 13–17 learners preparing for science, math, and robotics competitions.',
        agePolicy: 'youth_only',
        memberCount: 842,
        creatorUid: 'seed-sofia-mendez',
      },
      {
        name: 'Designers & Engineers Collective',
        category: 'Creative & Product',
        description: 'Cross-disciplinary skill swaps bridging industrial design, typography, and frontend engineering.',
        agePolicy: 'all_ages',
        memberCount: 690,
        creatorUid: 'seed-maya-lin',
      },
    ]);

    await db.insert(messages).values([
      {
        channelType: 'community',
        channelId: '1',
        senderUid: 'seed-dr-okonkwo',
        senderName: 'Dr. Chinedu Okonkwo',
        content: 'Welcome to this week’s Systems Reading Room. Share any architecture questions or paper summaries here.',
      },
      {
        channelType: 'community',
        channelId: '1',
        senderUid: 'seed-kenji-sato',
        senderName: 'Kenji Sato',
        content: 'Posted our low-power telemetry schematic notes in the Knowledge Library for anyone testing ARM boards.',
      },
      {
        channelType: 'community',
        channelId: '2',
        senderUid: 'seed-sofia-mendez',
        senderName: 'Sofia Mendez',
        content: 'Anyone studying classical mechanics for the regional physics qualifier this Saturday?',
      },
    ]);

    await db.insert(skillExchanges).values([
      {
        proposerUid: 'seed-maya-lin',
        proposerName: 'Maya Lin',
        teachSkill: 'Graphic Design',
        learnSkill: 'Python',
        exchangeType: 'free',
        status: 'open',
        sessionsCompleted: 6,
        notes: '4 weekly 45-minute sessions covering layout grids, brand systems, and Python scripting basics.',
      },
      {
        proposerUid: 'seed-kenji-sato',
        proposerName: 'Kenji Sato',
        teachSkill: 'Embedded Rust',
        learnSkill: 'TypeScript',
        exchangeType: 'free',
        status: 'open',
        sessionsCompleted: 4,
        notes: 'Hands-on microcontroller debugging swapped for modern full-stack TypeScript patterns.',
      },
      {
        proposerUid: GUEST_WORKSPACE_UID,
        proposerName: 'Aarav Sharma',
        partnerUid: 'seed-maya-lin',
        partnerName: 'Maya Lin',
        teachSkill: 'Python',
        learnSkill: 'Graphic Design',
        exchangeType: 'free',
        status: 'matched',
        sessionsCompleted: 2,
        notes: 'Session 2 completed: covered visual hierarchy and Python CSV automation.',
      },
    ]);

    await db.insert(mentorships).values([
      {
        mentorUid: 'seed-dr-okonkwo',
        mentorName: 'Dr. Chinedu Okonkwo',
        expertise: 'Machine Learning & Research Fellowships',
        organization: 'Munich Systems Institute',
        bio: '12 years guiding students from undergraduate research to peer-reviewed publications and global fellowships.',
        verified: true,
        availability: 'Thu 16:00–18:00 UTC',
        sessionType: '1:1',
        bookingStatus: 'available',
      },
      {
        mentorUid: 'seed-kenji-sato',
        mentorName: 'Kenji Sato',
        expertise: 'Hardware Prototyping & Embedded Systems',
        organization: 'Pacific Telemetry Lab',
        bio: 'Helps student teams take breadboard sensor prototypes to field-ready enclosures.',
        verified: true,
        availability: 'Sat 09:00–11:00 UTC',
        sessionType: 'group',
        bookingStatus: 'available',
      },
      {
        mentorUid: 'seed-maya-lin',
        mentorName: 'Maya Lin',
        expertise: 'Product Design & Portfolio Reviews',
        organization: 'Northlight Studio London',
        bio: 'Constructive portfolio critiques for students entering product design and creative engineering.',
        verified: true,
        availability: 'Wed 14:00–16:00 UTC',
        sessionType: '1:1',
        bookingStatus: 'available',
      },
    ]);

    await db.insert(innovationProjects).values([
      {
        title: 'SolarGrid Edge Telemetry Unit',
        field: 'Engineering & Clean Energy',
        problemStatement: 'Rural school solar microgrids lack affordable open-source diagnostics when battery banks degrade.',
        solutionSummary: 'A $28 ESP32/Rust telemetry module with local voltage alerts and predictive maintenance reports.',
        stage: 'prototype',
        creatorUid: GUEST_WORKSPACE_UID,
        creatorName: 'Aarav Sharma',
        teamMembers: ['Aarav Sharma', 'Kenji Sato'],
        milestones: [
          { id: 'm1', title: 'Voltage divider & ADC calibration', done: true },
          { id: 'm2', title: 'Low-power firmware sleep loop', done: true },
          { id: 'm3', title: 'Field durability enclosure test', done: false },
        ],
        feedbackCount: 9,
      },
      {
        title: 'OpenBraille STEM Diagram Converter',
        field: 'AI & Accessibility',
        problemStatement: 'Visually impaired students wait weeks for tactile versions of calculus and circuit diagrams.',
        solutionSummary: 'Structured diagram parser converting textbook plots into printable tactile SVG layouts.',
        stage: 'building',
        creatorUid: 'seed-maya-lin',
        creatorName: 'Maya Lin',
        teamMembers: ['Maya Lin', 'Dr. Chinedu Okonkwo'],
        milestones: [
          { id: 'm1', title: 'Graph axis extraction benchmark', done: true },
          { id: 'm2', title: 'Embosser spacing validation', done: false },
        ],
        feedbackCount: 14,
      },
    ]);

    await db.insert(opportunities).values([
      {
        title: 'Global Horizon STEM Merit Scholarship 2027',
        organization: 'Horizon Academic Foundation',
        category: 'scholarship',
        description: 'Tuition and research stipend for undergraduate and pre-university innovators across STEM and economics.',
        eligibility: 'Enrolled students aged 16+ with demonstrated community or research initiative.',
        officialUrl: 'https://horizonfoundation.example.org/scholarships/stem-2027',
        deadline: '2027-02-15',
        rewardOrGrant: '$15,000 Annual Grant',
        minAgeTier: 'minor_13_to_17',
        verified: true,
        bookmarkedBy: [GUEST_WORKSPACE_UID],
      },
      {
        title: 'Civic Climate & Grid Global Hackathon',
        organization: 'Open Infrastructure Alliance',
        category: 'hackathon',
        description: '48-hour global build sprint focused on resilient water, energy, and public education software.',
        eligibility: 'Open to teams of 2–4 students and builders worldwide.',
        officialUrl: 'https://openinfra.example.org/hackathon-2027',
        deadline: '2027-01-20',
        rewardOrGrant: '$8,000 Prototype Grants',
        minAgeTier: 'minor_13_to_17',
        verified: true,
        bookmarkedBy: [],
      },
      {
        title: 'Summer Research Systems Internship',
        organization: 'Munich Systems Institute',
        category: 'internship',
        description: '10-week paid research engineering placement working on reproducible ML tooling.',
        eligibility: 'University students 18+ with Python or C++/Rust experience.',
        officialUrl: 'https://munichsystems.example.org/internships',
        deadline: '2027-03-01',
        rewardOrGrant: 'Stipend + Relocation Support',
        minAgeTier: 'adult_18_plus',
        verified: true,
        bookmarkedBy: [],
      },
      {
        title: 'Technical Documentation & Diagram Illustrator (Contract)',
        organization: 'OpenCourse Commons',
        category: 'freelance',
        description: 'Create clear open-licensed engineering diagrams and interactive web guides for university physics modules.',
        eligibility: 'Verified adult skill providers (18+) with portfolio samples. Earnings depend on delivered milestones; no guaranteed income.',
        officialUrl: 'https://opencourse.example.org/contributors',
        deadline: '2027-01-31',
        rewardOrGrant: 'Milestone-based contract ($450–$900 per module)',
        minAgeTier: 'adult_18_plus',
        verified: true,
        bookmarkedBy: [],
      },
    ]);

    await db.insert(marketplaceListings).values([
      {
        title: 'Introduction to Algorithms (4th Ed.) — Clean Used Copy',
        listingType: 'textbook',
        sellerUid: 'seed-maya-lin',
        sellerName: 'Maya Lin',
        priceDisplay: '$34 (In-person / Request Quote)',
        location: 'Central Campus Hub',
        description: 'Hardcover in great condition with zero torn pages. Includes printed errata sheet.',
        academicIntegrityConfirmed: true,
        status: 'active',
      },
      {
        title: 'Linear Algebra & Eigenvalues — Senior Revision Compendium',
        listingType: 'senior_notes',
        sellerUid: 'seed-dr-okonkwo',
        sellerName: 'Dr. Chinedu Okonkwo',
        priceDisplay: 'Free / Study Exchange',
        location: 'Digital Library & Campus Print',
        description: 'Original study summaries and intuition proofs for revision purposes only (non-assessed study aid).',
        academicIntegrityConfirmed: true,
        status: 'active',
      },
      {
        title: 'Precision Thesis Printing, Spiral Binding & LaTeX Formatting',
        listingType: 'printing',
        sellerUid: 'seed-kenji-sato',
        sellerName: 'Apex Academic Print Studio',
        priceDisplay: 'Quote from $0.08/page + $4 binding',
        location: 'North Gate Academic Plaza',
        description: 'Same-day 100gsm laser printing, hard/spiral binding, and document margin formatting. Pickup or local courier.',
        academicIntegrityConfirmed: true,
        status: 'active',
      },
      {
        title: 'Meridian Independent Campus Bookstore & Stationery',
        listingType: 'bookstore',
        sellerUid: 'seed-maya-lin',
        sellerName: 'Meridian Books & Drafting',
        priceDisplay: 'Catalog Quotes Available',
        location: 'University Boulevard',
        description: 'Second-hand engineering texts, graph notebooks, architectural pens, and lab kits.',
        academicIntegrityConfirmed: true,
        status: 'active',
      },
    ]);

    await db.insert(knowledgeResources).values([
      {
        title: 'Visual Guide to Matrix Decompositions (SVD & PCA)',
        subject: 'Mathematics',
        authorName: 'Dr. Chinedu Okonkwo',
        contributorUid: 'seed-dr-okonkwo',
        licenseNote: 'CC BY-NC 4.0 Educational',
        summary: 'Geometric explanation of singular value decomposition with compression examples.',
        contentExcerpt:
          'Singular Value Decomposition factors any real m×n matrix A into U Σ V^T, separating rotation (V^T), axis scaling (Σ), and output rotation (U). In data science, truncating the smallest singular values preserves principal variance while discarding noise.',
        rating: 5,
        bookmarkCount: 64,
      },
      {
        title: 'Designing Low-Power Sensor Nodes with Embedded Rust',
        subject: 'Engineering',
        authorName: 'Kenji Sato',
        contributorUid: 'seed-kenji-sato',
        licenseNote: 'MIT Open Documentation',
        summary: 'Practical guide to sleep currents, ADC sampling windows, and memory safety on microcontrollers.',
        contentExcerpt:
          'To achieve multi-month battery operation, decouple sensor power rails with high-side MOSFET switches, enter deep-sleep between telemetry bursts, and validate packet framing with zero-copy buffers.',
        rating: 5,
        bookmarkCount: 41,
      },
      {
        title: 'Clear Technical Writing for Scholarship & Fellowship Essays',
        subject: 'Career & Writing',
        authorName: 'Maya Lin',
        contributorUid: 'seed-maya-lin',
        licenseNote: 'CC BY 4.0',
        summary: 'Evidence-driven structure for articulating research impact without vague buzzwords.',
        contentExcerpt:
          'Replace broad claims with the Problem → Action → Measured Outcome framework: state the specific gap you observed, the artifact or study you built, and what changed as a verifiable result.',
        rating: 5,
        bookmarkCount: 83,
      },
    ]);

    await db.insert(notifications).values([
      {
        userUid: GUEST_WORKSPACE_UID,
        title: 'Mutual Skill Match Ready',
        message: 'Maya Lin teaches Graphic Design and wants to learn Python—a 100% mutual match.',
        category: 'skills',
        isRead: false,
      },
      {
        userUid: GUEST_WORKSPACE_UID,
        title: 'Scholarship Deadline Reminder',
        message: 'Global Horizon STEM Merit Scholarship 2027 closes on 2027-02-15. Prepare documents in Action Agent.',
        category: 'opportunities',
        isRead: false,
      },
    ]);

    await db.insert(moderationReports).values([
      {
        reporterUid: 'seed-maya-lin',
        targetType: 'marketplace_listing',
        targetLabel: 'Unverified paid essay writing offer (removed)',
        reason: 'Violates OlymGate Academic Integrity policy.',
        status: 'resolved',
      },
    ]);
  } catch (error) {
    console.error('Database seed error:', error);
    throw new Error('Failed to initialize workspace records.', { cause: error });
  }
}

export async function ensureSeeded() {
  if (!seedPromise) {
    seedPromise = runIdempotentSeed().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  await seedPromise;
}

export async function getOrCreateUserProfile(params: {
  uid: string;
  email: string;
  displayName?: string;
  phoneNumber?: string | null;
}) {
  try {
    await ensureSeeded();
    const existing = await db
      .select()
      .from(users)
      .where(eq(users.uid, params.uid))
      .limit(1);

    if (existing.length > 0) {
      return existing[0];
    }

    const baseName =
      params.displayName?.trim() ||
      (params.phoneNumber ? `Member ${params.phoneNumber.slice(-4)}` : params.email.split('@')[0]) ||
      'OlymGate Member';
    const baseUsername = `${baseName.toLowerCase().replace(/[^a-z0-9]/g, '_').slice(0, 14)}_${params.uid.slice(-4)}`;
    const isAdmin = params.email.toLowerCase() === ADMIN_EMAIL.toLowerCase();
    const isGuest = params.uid === GUEST_WORKSPACE_UID;

    const inserted = await db
      .insert(users)
      .values({
        uid: params.uid,
        email: params.email,
        phoneNumber: params.phoneNumber ?? null,
        fullName: baseName,
        username: baseUsername,
        role: isAdmin ? 'admin' : 'student',
        age: isGuest ? 21 : null,
        ageTier: 'adult_18_plus',
        guardianConsentVerified: true,
        qualifications: isGuest ? 'B.Sc Computer Science & Applied AI' : '',
        aboutDetails: isGuest
          ? 'Exploring applied AI systems, open research, and renewable hardware on OlymGate.'
          : '',
        onboardingCompleted: isGuest,
        bio: isGuest
          ? 'Exploring knowledge, AI intelligence, and collaborative projects on OlymGate.'
          : '',
        country: 'Global',
        learningLevel: 'intermediate',
        interests: ['Artificial Intelligence', 'Research', 'Innovation'],
        skillsToTeach: [],
        skillsToLearn: [],
        themePreset: 'galaxy-vision',
        isVerified: isAdmin,
        allowDirectMessages: true,
        reputationPoints: 150,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email: params.email, updatedAt: new Date() },
      })
      .returning();

    return inserted[0];
  } catch (error) {
    console.error('getOrCreateUserProfile failed:', error);
    throw new Error('Could not load user profile.', { cause: error });
  }
}

export async function getAllWorkspaceData(uid: string) {
  try {
    await ensureSeeded();
    const [
      allUsers,
      memory,
      usage,
      allConnections,
      allCommunities,
      allMessages,
      allSkills,
      allMentors,
      allProjects,
      allOpportunities,
      allApplications,
      allListings,
      allOrders,
      allResources,
      userNotifications,
      reports,
    ] = await Promise.all([
      db.select().from(users).orderBy(desc(users.reputationPoints)),
      db.select().from(aiMemoryItems).where(eq(aiMemoryItems.userUid, uid)).orderBy(desc(aiMemoryItems.createdAt)),
      db.select().from(aiUsageLogs).orderBy(desc(aiUsageLogs.createdAt)).limit(30),
      db.select().from(connections).orderBy(desc(connections.createdAt)),
      db.select().from(communities).orderBy(desc(communities.memberCount)),
      db.select().from(messages).orderBy(messages.createdAt),
      db.select().from(skillExchanges).orderBy(desc(skillExchanges.createdAt)),
      db.select().from(mentorships).orderBy(desc(mentorships.verified)),
      db.select().from(innovationProjects).orderBy(desc(innovationProjects.createdAt)),
      db.select().from(opportunities).orderBy(opportunities.deadline),
      db.select().from(actionApplications).where(eq(actionApplications.userUid, uid)).orderBy(desc(actionApplications.updatedAt)),
      db.select().from(marketplaceListings).orderBy(desc(marketplaceListings.createdAt)),
      db.select().from(serviceOrders).orderBy(desc(serviceOrders.createdAt)),
      db.select().from(knowledgeResources).orderBy(desc(knowledgeResources.bookmarkCount)),
      db.select().from(notifications).where(eq(notifications.userUid, uid)).orderBy(desc(notifications.createdAt)),
      db.select().from(moderationReports).orderBy(desc(moderationReports.createdAt)),
    ]);

    return {
      users: allUsers,
      memory,
      usage,
      connections: allConnections,
      communities: allCommunities,
      messages: allMessages,
      skillExchanges: allSkills,
      mentorships: allMentors,
      projects: allProjects,
      opportunities: allOpportunities,
      applications: allApplications,
      marketplaceListings: allListings,
      serviceOrders: allOrders,
      knowledgeResources: allResources,
      notifications: userNotifications,
      moderationReports: reports,
    };
  } catch (error) {
    console.error('getAllWorkspaceData failed:', error);
    throw new Error('Failed to load ecosystem data.', { cause: error });
  }
}
