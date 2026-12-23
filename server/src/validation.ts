import { z } from 'zod';

export const availabilitySlotSchema = z.object({
  day: z.enum(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']),
  start: z.string().regex(/^\d{2}:\d{2}$/),
  end: z.string().regex(/^\d{2}:\d{2}$/),
});

export const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(6).max(128),
  department: z.string().trim().max(80).optional().default(''),
  yearOfStudy: z.string().trim().max(40).optional().default(''),
  bio: z.string().trim().max(400).optional().default(''),
});

export const loginSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(1),
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  department: z.string().trim().max(80).optional(),
  yearOfStudy: z.string().trim().max(40).optional(),
  bio: z.string().trim().max(400).optional(),
  timezone: z.string().trim().max(60).optional(),
  preferredMode: z.string().trim().max(80).optional(),
  availability: z.array(availabilitySlotSchema).max(21).optional(),
});

export const addUserSkillSchema = z.object({
  skillId: z.string().trim().min(1).optional(),
  customSkillName: z.string().trim().min(2).max(60).optional(),
  customCategory: z.string().trim().min(2).max(40).optional(),
  role: z.enum(['teach', 'learn']),
  level: z.enum(['Beginner', 'Intermediate', 'Advanced', 'Expert']),
  note: z.string().trim().max(240).optional().default(''),
  urgency: z.enum(['Low', 'Medium', 'High']).optional().default('Medium'),
});

export const createRequestSchema = z.object({
  skillId: z.string().trim().min(1),
  title: z.string().trim().min(4).max(120),
  description: z.string().trim().min(10).max(800),
  targetLevel: z.enum(['Beginner', 'Intermediate', 'Advanced']).optional().default('Beginner'),
  preferredWindow: z.string().trim().min(2).max(120),
  durationMins: z.number().int().min(15).max(120).optional().default(45),
  urgency: z.enum(['Low', 'Medium', 'High']).optional().default('Medium'),
});

export const acceptRequestSchema = z.object({
  scheduledAt: z.string().trim().min(4),
  durationMins: z.number().int().min(15).max(120).optional(),
});

export const createSessionSchema = z.object({
  teacherId: z.string().trim().min(1),
  skillId: z.string().trim().min(1),
  title: z.string().trim().min(3).max(120),
  goal: z.string().trim().max(500).optional().default(''),
  scheduledAt: z.string().trim().min(4),
  durationMins: z.number().int().min(15).max(120).optional().default(45),
});

export const startTopicSchema = z.object({
  title: z.string().trim().min(2).max(100),
  note: z.string().trim().max(300).optional().default(''),
  resourceUrl: z.string().trim().max(300).optional().default(''),
  parentTopicId: z.string().trim().nullable().optional(),
  finishCurrent: z.boolean().optional().default(true),
});

export const updateTopicNoteSchema = z.object({
  note: z.string().trim().max(300).optional(),
  resourceUrl: z.string().trim().max(300).optional(),
});

export const feedbackSchema = z.object({
  rating: z.number().int().min(1).max(5),
  tags: z.array(z.string().trim().min(2).max(40)).max(6).optional().default([]),
  comment: z.string().trim().max(600).optional().default(''),
  topicsAchieved: z.array(z.string().trim()).max(30).optional().default([]),
});

export const whiteboardSchema = z.object({
  snapshot: z.string().max(2_000_000),
});

export const quizSubmitSchema = z.object({
  skillId: z.string().trim().min(1),
  answers: z.array(
    z.object({
      questionId: z.string().trim().min(1),
      selectedIndex: z.number().int().min(0).max(10),
    })
  ).min(1),
});

export const createReportSchema = z.object({
  reason: z.enum(['no_teaching', 'no_show', 'fake_session', 'inappropriate', 'spam_harassment']),
  details: z
    .string()
    .trim()
    .min(25, 'Provide at least 25 characters describing what happened so admins can review fairly.')
    .max(1000),
  confirmParticipated: z.literal(true, {
    errorMap: () => ({ message: 'Confirm that you participated in this session and are reporting in good faith.' }),
  }),
});

export const adminResolveReportSchema = z.object({
  status: z.enum(['reviewing', 'resolved', 'dismissed']),
  adminNote: z.string().trim().max(600).optional().default(''),
  revokeTeacherCredits: z.boolean().optional().default(false),
  suspendReportedUser: z.boolean().optional().default(false),
});

export const adminUserStatusSchema = z.object({
  suspended: z.boolean(),
  reason: z.string().trim().max(300).optional().default(''),
});
