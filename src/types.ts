import type {
  HeroSlideActionTarget,
  HeroSlideItem,
  SeasonalThemeConfig,
  SeasonKey,
} from './lib/seasonalThemeEngine';

export type { HeroSlideActionTarget, HeroSlideItem, SeasonalThemeConfig, SeasonKey };

export type UserRole = 'SUPER_ADMIN' | 'ADMIN' | 'MANAGER' | 'TEACHER' | 'PARENT' | 'STUDENT';

export type TeacherGroup = 'SUBJECT' | 'TUTOR_REVIEW';

export type BillingCycle = 'MONTHLY' | 'ANNUAL_12M';

export type FrontendMode = 'TEACHER_STUDENT' | 'PARENT' | 'NEW_CUSTOMER';

export type Language = 'vi' | 'en';

export type EducationLevel = 'CAP_1' | 'CAP_2' | 'CAP_3';

export interface EducationLevelVisibilityConfig {
  /** Bật/tắt công khai (publish/unpublish) toàn khối trong Cấp 1 (Khối 1–5). */
  CAP_1: boolean;
  /** Bật/tắt công khai (publish/unpublish) toàn khối trong Cấp 2 (Khối 6–9). */
  CAP_2: boolean;
  /** Bật/tắt công khai (publish/unpublish) toàn khối trong Cấp 3 (Khối 10–12). */
  CAP_3: boolean;
  /** Danh sách khối lớp cụ thể bị tạm ẩn riêng lẻ (1..12), cho phép ẩn/hiện chi tiết trong từng cấp. */
  hiddenGrades?: number[];
  /** Áp dụng tự động lọc khối đang tạm ẩn ngay trong các phân hệ quản trị CMS (có nút xem nhanh để quản trị viên bật lại). */
  applyInCmsViews?: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

export type SessionPeriod = 'SANG' | 'CHIEU' | 'TOI';

export type ShiftCode = 'CA_1' | 'CA_2';

export type DayOfWeek = 'T2' | 'T3' | 'T4' | 'T5' | 'T6' | 'T7';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  photoURL?: string;
  role: UserRole;
  linkedStudentId?: string;
  linkedStudentIds?: string[];
  linkedTeacherId?: string;
  authProvider?: 'GOOGLE_FIREBASE' | 'LOCAL_SESSION';
  loginChannel?:
    | 'GMAIL'
    | 'STAFF_GMAIL'
    | 'PARENT_GMAIL'
    | 'STUDENT_GMAIL'
    | 'PARENT_PHONE'
    | 'STUDENT_CODE'
    | 'DEMO';
}

export interface AuthPolicy {
  allowParentPhoneLogin: boolean;
  requireParentPinOrCode: boolean;
  allowParentGmailLogin: boolean;
  allowStudentCodeLogin: boolean;
  requirePhoneLast4ForStudentCode: boolean;
  allowStudentParentPhoneLogin: boolean;
  allowStudentParentGmailLogin: boolean;
  allowStudentPersonalGmail: boolean;
  minGradeForPersonalGmail: number;
  requireAuthForClassroom: boolean;
  allowDemoPreview: boolean;
}

export interface AccessAuditLog {
  id: string;
  createdAt: string;
  actorEmail: string;
  actorRole: UserRole | 'GUEST';
  action: string;
  target?: string;
  targetLabel?: string;
  detail: string;
  status?: 'SUCCESS' | 'DENIED' | 'UPDATED';
}

export interface SiteConfig {
  domain: string;
  centerName: string;
  shortName: string;
  slogan: string;
  philosophy: string;
  seoTitle: string;
  seoDescription: string;
  hotlineZalo: string;
  zaloUrl: string;
  facebookUrl?: string;
  contactEmail: string;
  campus1: string;
  campus1MapUrl?: string;
  campus2: string;
  campus2MapUrl?: string;
  campus3?: string;
  campus3MapUrl?: string;
  announcementBanner: string;
  showAnnouncement: boolean;
  defaultFrontendMode: FrontendMode;
  heroTitleTeacherStudent: string;
  heroSubtitleTeacherStudent: string;
  heroTitleParent: string;
  heroSubtitleParent: string;
  heroTitleCustomer: string;
  heroSubtitleCustomer: string;
  heroImageUrl: string;
  heroCaption: string;
  annualDiscountPercent: number;
  bankName: string;
  bankAccount: string;
  bankOwner: string;
  momoPhone: string;
  enableAiAdvisor: boolean;
  /** Bật hỗ trợ AI bổ trợ tùy chọn (mặc định TẮT — lõi hệ thống chạy 100% thuần code xác định). */
  enableOptionalAiBoost?: boolean;
  enableOnlineExams: boolean;
  enableOnlinePayment: boolean;
  authPolicy?: AuthPolicy;
  levelVisibility?: EducationLevelVisibilityConfig;
  seasonalTheme?: SeasonalThemeConfig;
  heroSlides?: HeroSlideItem[];
  updatedBy?: string;
  updatedAt?: string;
}

export interface UserProfileDoc {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  role: UserRole;
  phone?: string;
  preferredView?: FrontendMode;
  linkedStudentId?: string;
  linkedStudentIds?: string[];
  linkedTeacherId?: string;
  active: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface RoleInviteDoc {
  email: string;
  role: Exclude<UserRole, 'SUPER_ADMIN'>;
  displayName?: string;
  linkedStudentId?: string;
  linkedTeacherId?: string;
  createdBy: string;
  createdAt?: string;
}

export type CourseCategory = 'VAN_HOA' | 'STEM_DOC_BAN';

export type CanonicalCourseKey =
  | 'primary_skills'
  | 'thcs_full'
  | 'thpt_subject'
  | 'software_coding'
  | 'arduino_robotics'
  | 'video_creator'
  | 'advanced_it';

export interface CoursePackage {
  id: string;
  courseKey?: CanonicalCourseKey;
  category?: CourseCategory;
  level: EducationLevel;
  title: string;
  titleEn: string;
  grades: string;
  billingModel: 'TUTORING' | 'ALL_IN_ONE' | 'PER_SUBJECT';
  monthlyPrice: number;
  unitLabel?: string;
  maxGroupSize?: number;
  annualDiscountPercent: number;
  boardingAddonPrice?: number;
  shuttleAddonPrice?: number;
  subjects: string[];
  highlights: string[];
  highlightsEn: string[];
  imageUrl: string;
  badgeNote?: string;
  teacherSummary?: string;
  ctaLabel?: string;
  sortOrder?: number;
  isActive?: boolean;
  updatedAt?: string;
}

export interface PricingRulesConfig {
  boardingFee: number;
  shuttleFee: number;
  annualDiscountPct: number;
  sibling2Pct: number;
  sibling3Pct: number;
  sibling4Pct: number;
  maxGroupSize: number;
  updatedAt?: string;
  updatedBy?: string;
}

export interface LessonPrepRecord {
  id: string;
  title: string;
  grade: number;
  level: EducationLevel;
  subject: string;
  weekNumber: number;
  schoolTag: string;
  summary: string;
  keyTakeaways?: string[];
  r2FileKey?: string;
  fileUrl?: string;
  isPublished: boolean;
  updatedAt: string;
  updatedBy?: string;
}

export interface DynamicTokensPayload {
  version: number;
  updatedAt: string;
  flatTokens: Record<string, string>;
  courses: Record<
    string,
    {
      id: string;
      title: string;
      category: CourseCategory;
      priceNum: number;
      price: string;
      unit: string;
      max_group: number;
    }
  >;
  addons: {
    boarding: { priceNum: number; price: string };
    shuttle: { priceNum: number; price: string };
  };
  discounts: {
    annual_pct: number;
    sibling_2_pct: number;
    sibling_3_pct: number;
    sibling_4_pct: number;
  };
  stats: {
    teachers_count: number;
    active_students: number;
    exam_sets_count: number;
    lesson_preps_count: number;
    group_size_max: number;
  };
}

export type CampusCode = string;

export interface CampusInfo {
  code: CampusCode;
  shortLabel: string;
  name: string;
  address?: string;
  mapUrl?: string;
  active: boolean;
}

export interface Room {
  id: string;
  code: string;
  name: string;
  campus: string;
  capacity: number;
  active: boolean;
  note?: string;
}

export interface TeacherTeachingRule {
  id: string;
  /** Mã cơ sở áp dụng quy tắc (VD: CS1, CS2, CS3...) */
  campus: CampusCode;
  /** Môn học áp dụng tại cơ sở này */
  subject: string;
  /** Các khối lớp (1..12) GV dạy môn này tại cơ sở này. Rỗng = mọi khối (1–12). */
  grades: number[];
  /** Checklist ID phòng học được phép/ưu tiên cho (Cơ sở + Môn). Rỗng = mọi phòng thuộc cơ sở này. */
  allowedRoomIds: string[];
  /** STRICT = bắt buộc chỉ xếp các phòng đã chọn; PREFERRED = ưu tiên các phòng đã chọn */
  roomConstraintMode?: 'STRICT' | 'PREFERRED';
}

export type TeacherAvatarMode = 'CUSTOM' | 'PRESET' | 'HIDDEN';

export interface Teacher {
  id: string;
  name: string;
  shortName: string;
  teacherGroup: TeacherGroup;
  subjects: string[];
  /** Các khối lớp GV có thể giảng dạy (1..12). Rỗng/undefined = dạy linh hoạt mọi khối. */
  teachableGrades?: number[];
  /** Các cơ sở GV có thể nhận lớp (CS1, CS2, CS3...). Mặc định hỗ trợ các cơ sở đang mở. */
  campuses?: CampusCode[];
  /** Checklist phòng học tổng quát GV được phép/ưu tiên đứng lớp (ID phòng). Rỗng = mọi phòng thuộc cơ sở đã chọn. */
  allowedRoomIds?: string[];
  /** Ma trận năng lực 4 chiều: (Cơ sở × Môn học) → (Khối lớp + Checklist phòng học) */
  teachingMatrix?: TeacherTeachingRule[];
  /** Tùy chọn chuyên môn "Hỗ trợ nhiều môn" cho GV Trả bài, kiểm tra soạn bài, bổ túc. */
  multiSubjectSupport?: boolean;
  degree: string;
  experienceYears: number;
  phone: string;
  email?: string;
  roomDefault: string;
  status: 'ACTIVE' | 'ON_LEAVE';
  /** Ảnh đại diện vuông 1:1 (tải lên R2/server, chọn ảnh mẫu, hoặc không hiển thị) */
  avatarUrl?: string;
  avatarMode?: TeacherAvatarMode;
  avatarPresetId?: string;
  availability?: string[];
  scheduleAlertEnabled?: boolean;
  scheduleAlertSound?: boolean;
  /** Kênh nhận tự động thông báo khi Admin thay đổi TKB liên quan đến lịch dạy */
  scheduleAlertChannels?: {
    web: boolean;
    zalo: boolean;
    email: boolean;
  };
  lastTimetableAckAt?: string;
  profileUpdatedAt?: string;
  profileUpdatedBy?: string;
}

export interface TeacherLeave {
  id: string;
  teacherId: string;
  teacherName: string;
  day: DayOfWeek;
  dateLabel: string;
  period: 'ALL' | SessionPeriod;
  shift?: ShiftCode;
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  createdBy: string;
  reviewedBy?: string;
  createdAt: string;
  affectedSlotIds?: string[];
  resolutionType?: 'SUBSTITUTE_ASSIGNED' | 'CLASS_CANCELLED_NOTIFIED';
  substituteTeacherId?: string;
  substituteTeacherName?: string;
  parentNoticeSentAt?: string;
}

export interface TimetableChangeSnapshot {
  day: DayOfWeek;
  period: SessionPeriod;
  shift: ShiftCode;
  timeRange: string;
  centerClass: string;
  groupLabel?: string;
  subject: string;
  teacherId: string;
  teacherName: string;
  room: string;
  campus?: CampusCode;
  status: TimetableSlot['status'];
  slotType: TimetableSlot['slotType'];
  note?: string;
}

export interface TimetableChangeEvent {
  id: string;
  version: number;
  createdAt: string;
  updatedBy: string;
  action: 'ADDED' | 'UPDATED' | 'REMOVED' | 'SUBSTITUTED' | 'CANCELLED' | 'BULK_IMPORT';
  slotId?: string;
  summary: string;
  before?: TimetableChangeSnapshot;
  after?: TimetableChangeSnapshot;
  affectedTeacherIds: string[];
  acknowledgedByTeacherIds: string[];
}

export interface SubstituteSuggestion {
  teacherId: string;
  teacherName: string;
  shortName: string;
  teacherGroup: TeacherGroup;
  subjects: string[];
  phone: string;
  email?: string;
  score: number;
  subjectMatch: boolean;
  availableForAllShifts: boolean;
  conflictCount: number;
  reasons: string[];
}

export interface FamilyProfile {
  id: string;
  parentName: string;
  parentPhone: string;
  parentZalo?: string;
  parentEmails?: string[];
  siblingDiscountPercent: number;
  defaultBillingCycle: BillingCycle;
  note?: string;
}

export type StudentAccessStatus = 'ACTIVE' | 'PENDING_VERIFY' | 'LOCKED';

export type StudentAvatarMode = 'CUSTOM' | 'PRESET' | 'HIDDEN';

export interface CenterClassConfig {
  id: string;
  name: string;
  grade: number;
  level: EducationLevel;
  campus: CampusCode;
  defaultRoom: string;
  homeroomTeacherId?: string;
  homeroomTeacherName?: string;
  capacity: number;
  active: boolean;
  note?: string;
  createdAt?: string;
  updatedAt?: string;
}

/**
 * Nhóm Kiểm và Trả bài gắn với một Lớp học tại Trung tâm.
 * Đồng bộ 2 chiều với các ca TRA_BAI (groupLabel + teacherId + studentIds) trên Thời khóa biểu.
 */
export interface ReviewGroup {
  id: string;
  centerClass: string;
  grade: number;
  /** Tên nhóm trả bài trong lớp (VD: "Nhóm 1", "Nhóm 2", "Nhóm Tăng cường") */
  name: string;
  /** Giáo viên phụ trách Kiểm và Trả bài của nhóm */
  tutorTeacherId?: string;
  tutorTeacherName?: string;
  /** Phòng trả bài mặc định (tùy chọn) */
  room?: string;
  /** Danh sách ID học sinh thuộc nhóm trả bài này */
  studentIds: string[];
  note?: string;
  active: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface Student {
  id: string;
  ownerUid?: string;
  familyId?: string;
  code: string;
  qrToken?: string;
  parentLinkCode?: string;
  fullName: string;
  grade: number;
  level: EducationLevel;
  /** Lớp học tại Trung tâm Nhân Trí (do Admin/Quản lý đặt tên & xếp TKB) */
  centerClass: string;
  enrolledClasses?: string[];
  /** Lớp chính khóa tại trường học (Học sinh, Phụ huynh hoặc Quản lý tự nhập) */
  schoolClass: string;
  school: string;
  /** Thời điểm bắt đầu học tại Nhân Trí (VD: "Đầu năm", "Đầu HK2") */
  enrollmentTiming?: string;
  homeroomTeacherId?: string;
  homeroomTeacher: string;
  roomId?: string;
  room: string;
  /** Ảnh đại diện vuông 1:1 của học sinh (tải lên máy tính/Drive, ảnh mẫu, hoặc ẩn ảnh) */
  avatarUrl?: string;
  avatarMode?: StudentAvatarMode;
  avatarPresetId?: string;
  parentName: string;
  parentPhone: string;
  parentSecondaryPhone?: string;
  parentZalo: string;
  parentEmails?: string[];
  studentPhone?: string;
  studentEmail?: string;
  allowPersonalGmailOverride?: boolean;
  accessPin?: string;
  accessStatus?: StudentAccessStatus;
  accessNote?: string;
  lastLoginAt?: string;
  packageType: 'TUTORING' | 'ALL_IN_ONE' | 'PER_SUBJECT';
  hasBoarding: boolean;
  hasShuttle: boolean;
  annualPrepaid: boolean;
  peConflictDay?: DayOfWeek;
  peConflictShift?: string;
  eveningMakeupSlot?: string;
  enrolledSubjects: string[];
  status: 'ACTIVE' | 'PAUSED';
  /** Ví buổi học bù tích lũy khi nghỉ có phép / trùng thể dục */
  makeupCredits?: number;
  /** Số dư học phí bảo lưu (VNĐ) chuyển sang kỳ sau */
  tuitionCreditBalance?: number;
  /** Năm học hiện tại của hồ sơ (VD: "2026-2027") */
  academicYear?: string;
}

export type SmartImportEntityType = 'STUDENTS' | 'TEACHERS' | 'SCORES' | 'TIMETABLE';

export type TimetableSyncMode = 'UPSERT' | 'APPEND' | 'REPLACE_ALL';

export type PrintTemplateEntityType = 'STUDENTS' | 'TEACHERS';

export type PrintTemplatePreset = 'SIMPLE' | 'FULL' | 'CUSTOM';

export type PrintTemplateGroupBy =
  | 'NONE'
  | 'CLASS'
  | 'GRADE'
  | 'LEVEL'
  | 'TEACHER_GROUP'
  | 'STATUS';

export interface PrintTemplateBlocks {
  showLogoHeader: boolean;
  showWatermark: boolean;
  showFilterSummary: boolean;
  showRowNumbers: boolean;
  showSummaryStats: boolean;
  showSignatures: boolean;
  signatureLabels: string[];
}

export interface PrintTemplate {
  id: string;
  name: string;
  description?: string;
  entityType: PrintTemplateEntityType;
  presetBase: PrintTemplatePreset;
  customTitle: string;
  orientation: 'portrait' | 'landscape';
  fontSize: 'sm' | 'md' | 'lg';
  groupBy: PrintTemplateGroupBy;
  columns: string[];
  extraBlankColumns: string[];
  blocks: PrintTemplateBlocks;
  isSystemDefault?: boolean;
  createdBy?: string;
  updatedBy?: string;
  updatedAt?: string;
}

export interface DataHealthIssue {
  id: string;
  severity: 'HIGH' | 'MEDIUM' | 'LOW';
  category:
    | 'ORPHAN_TIMETABLE_TEACHER'
    | 'ORPHAN_TIMETABLE_ROOM'
    | 'MISSING_STUDENT_FK'
    | 'UNLINKED_FAMILY_SIBLING'
    | 'MISSING_QR_TOKEN'
    | 'DUPLICATE_STUDENT_CODE'
    | 'ORPHAN_SCORE_OR_TUITION';
  entityLabel: string;
  detail: string;
  autoFixable: boolean;
}

export interface DataHealthReport {
  checkedAt: string;
  totalChecks: number;
  healthyScore: number;
  issues: DataHealthIssue[];
  stats: {
    teachers: number;
    students: number;
    families: number;
    rooms: number;
    timetableSlots: number;
    scores: number;
    tuition: number;
    printTemplates: number;
  };
}

export type StudentRecord = Student;

export interface TimetableSlot {
  id: string;
  weekLabel: string;
  period: SessionPeriod;
  shift: ShiftCode;
  timeRange: string;
  day: DayOfWeek;
  centerClass: string;
  /** Nhãn nhóm nhỏ khi tách 1 lớp ra nhiều nhóm tự học / trả bài song song (VD: "Nhóm 1", "Nhóm 2"). */
  groupLabel?: string;
  /** Danh sách ID học sinh cụ thể nếu chia nhóm cố định (tùy chọn). */
  studentIds?: string[];
  subject: string;
  teacherId: string;
  teacherName: string;
  roomId?: string;
  room: string;
  /** Cơ sở diễn ra ca học (CS1 / CS2), tự suy luận theo phòng học. */
  campus?: CampusCode;
  slotType: 'MAIN' | 'TRA_BAI' | 'PHU_DAO' | 'BU_THE_DUC';
  status: 'SCHEDULED' | 'TEACHER_ABSENT' | 'SUBSTITUTED' | 'OFF';
  note?: string;
}

export type ScoreExamType =
  | 'MIENG'
  | '15_PHUT'
  | '1_TIET'
  | 'GIUA_KY'
  | 'CUOI_KY'
  | 'TRAC_NGHIEM_ONLINE';

export type ScoreInputMethod =
  | 'MANUAL'
  | 'SMART_PHOTO_AI'
  | 'BULK_MANUAL'
  | 'BULK_PHOTO_AI';

export type ScoreVerificationStatus = 'VERIFIED' | 'PENDING_VERIFY' | 'FLAGGED' | 'REJECTED';

export interface ScoreRecord {
  id: string;
  ownerUid?: string;
  studentId: string;
  studentName: string;
  centerClass: string;
  subject: string;
  examType: ScoreExamType;
  score: number;
  maxScore: number;
  date: string;
  school?: string;
  source: 'SELF_ENTRY' | 'AI_SCAN' | 'TEACHER' | 'ONLINE_QUIZ';
  verified: boolean;
  aiSummary?: string;
  strengths?: string[];
  improvements?: string[];
  imageUrl?: string;
  inputMethod?: ScoreInputMethod;
  submittedByName?: string;
  submittedByRole?: UserRole;
  submittedByEmail?: string;
  verificationStatus?: ScoreVerificationStatus;
  verifiedBy?: string;
  verifiedAt?: string;
  archiveId?: string;
  archiveFolderPath?: string;
  archiveImageHash?: string;
  csvRow?: string;
  aiConfidence?: number;
  anomalyFlags?: string[];
}

export interface ExamArchiveItem {
  id: string;
  studentId: string;
  studentCode: string;
  studentName: string;
  centerClass: string;
  subject: string;
  examType: ScoreExamType;
  folderPath: string;
  imageUrl?: string;
  imageHash?: string;
  originalKB?: number;
  compressedKB?: number;
  isMonochrome?: boolean;
  csvContent?: string;
  extractedScore?: number;
  maxScore?: number;
  examDate?: string;
  aiConfidence?: number;
  aiSummary?: string;
  weakTopics?: string[];
  strengths?: string[];
  improvements?: string[];
  status: 'QUEUED' | 'PROCESSING' | 'DONE' | 'FAILED';
  errorMessage?: string;
  verificationStatus: ScoreVerificationStatus;
  anomalyFlags: string[];
  linkedScoreId?: string;
  inputMethod: ScoreInputMethod;
  submittedByName: string;
  submittedByRole: UserRole;
  submittedByEmail?: string;
  createdAt: string;
  completedAt?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  promotedToLibrary?: boolean;
}

export interface ScoreSubmissionAuditLog {
  id: string;
  timestamp: string;
  actorName: string;
  actorRole: UserRole;
  actorEmail?: string;
  studentId: string;
  studentName: string;
  centerClass: string;
  subject: string;
  examType: ScoreExamType;
  score: number;
  inputMethod: ScoreInputMethod;
  verificationStatus: ScoreVerificationStatus;
  folderPath?: string;
  csvSnippet?: string;
  anomalyFlags?: string[];
  note?: string;
}

export type SchoolLevel = 'TIEU_HOC' | 'THCS' | 'THPT';

export interface SchoolInfo {
  id: string;
  name: string;
  level: SchoolLevel;
  district?: string;
  address?: string;
  active: boolean;
  createdAt?: string;
}

export interface AttendanceRecord {
  id: string;
  ownerUid?: string;
  date: string;
  studentId: string;
  studentName: string;
  centerClass: string;
  shiftLabel: string;
  status: 'PRESENT' | 'LATE' | 'ABSENT' | 'EXCUSED' | 'MAKEUP_EVENING';
  note?: string;
  parentNotified: boolean;
}

export interface TuitionRecord {
  id: string;
  ownerUid?: string;
  familyId?: string;
  studentId: string;
  studentName: string;
  centerClass: string;
  parentPhone: string;
  monthLabel: string;
  billingCycle?: BillingCycle;
  monthsCount?: number;
  baseAmount: number;
  boardingAmount: number;
  shuttleAmount: number;
  siblingDiscountPercent?: number;
  annualDiscountPercent?: number;
  siblingDiscountAmount?: number;
  annualDiscountAmount?: number;
  discountAmount: number;
  totalAmount: number;
  paidAmount: number;
  dueDate: string;
  status: 'PAID' | 'DUE_SOON' | 'OVERDUE';
  paymentMethod?: 'VIETQR' | 'MOMO' | 'ZALOPAY' | 'CASH';
  paidAt?: string;
  remindersSent: number;
  /** Mã biên lai điện tử (VD: BL-202611-001) & mã xác thực công khai */
  receiptCode?: string;
  receiptVerifyToken?: string;
  bankTxRef?: string;
}

export interface ExpenseRecord {
  id: string;
  date: string;
  category: 'SALARY' | 'MEALS' | 'UTILITIES' | 'MATERIALS';
  description: string;
  amount: number;
}

export interface ExamQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface NationalExam {
  id: string;
  title: string;
  level: EducationLevel;
  grade: number;
  subject: string;
  durationMinutes: number;
  curriculumStandard: string;
  difficulty: 'CO_BAN' | 'KHA' | 'NANG_CAO';
  attemptsCount: number;
  questions: ExamQuestion[];
}

export interface ProspectRegistrationMeta {
  trackingCode: string;
  applicantRole: 'PARENT' | 'STUDENT';
  studentName: string;
  parentName?: string;
  parentPhone: string;
  email?: string;
  studentEmail?: string;
  grade: number;
  school?: string;
  courseId?: string;
  courseTitle?: string;
  selectedSubjects?: string[];
  hasBoarding?: boolean;
  hasShuttle?: boolean;
  annualPrepaid?: boolean;
  approvalStatus: 'PENDING' | 'APPROVED';
  approvedAt?: string;
  approvedBy?: string;
  convertedStudentId?: string;
  convertedStudentCode?: string;
  convertedCenterClass?: string;
  provisionedEmail?: string;
}

export interface FeedbackTicket {
  id: string;
  authorUid?: string;
  createdAt: string;
  authorName: string;
  authorRole: UserRole | 'GUEST';
  phone?: string;
  category: 'CONSULTATION' | 'FEEDBACK' | 'SCHEDULE_CHANGE' | 'TUITION';
  subject: string;
  message: string;
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';
  reply?: string;
  prospectMeta?: ProspectRegistrationMeta;
}

export type NotificationChannel = 'APP' | 'WEB' | 'ZALO' | 'EMAIL' | 'FACEBOOK';

export interface AppNotification {
  id: string;
  targetUid?: string;
  createdAt: string;
  title: string;
  body: string;
  channel: NotificationChannel;
  targetRole: UserRole | 'ALL';
  read: boolean;
}

export type SocialPlatform = 'FACEBOOK' | 'YOUTUBE' | 'TIKTOK' | 'ZALO';
export type SocialMediaType = 'VIDEO' | 'REEL' | 'ARTICLE' | 'PHOTO' | 'POST';

export interface SocialChannelConfig {
  id: string;
  platform: SocialPlatform;
  label: string;
  handle: string;
  url: string;
  youtubeChannelId?: string;
  autoSyncEnabled: boolean;
  active: boolean;
  lastSyncedAt?: string;
}

export interface SocialActivityPost {
  id: string;
  platform: SocialPlatform;
  mediaType: SocialMediaType;
  title: string;
  excerpt: string;
  summary?: string;
  category: string;
  tagLabel?: string;
  sourceUrl: string;
  url?: string;
  embedUrl?: string;
  thumbnailUrl: string;
  publishedAt: string;
  viewCount: number;
  featured: boolean;
  visible: boolean;
  source?: 'AUTO_YOUTUBE' | 'AUTO_LINK' | 'MANUAL';
  createdBy?: string;
}

export interface NotificationSystemConfig {
  id?: string;
  enabled: boolean;
  leadMinutes: number;
  channelsEnabled: {
    WEB: boolean;
    ZALO: boolean;
    EMAIL: boolean;
    FACEBOOK: boolean;
  };
  zaloOaId?: string;
  zaloWebhookUrl?: string;
  emailWebhookUrl?: string;
  facebookWebhookUrl?: string;
  unifiedWebhookUrl?: string;
  messageTemplate: string;
  updatedBy?: string;
  updatedAt?: string;
}

export interface UserNotificationPreference {
  userId: string;
  role: UserRole;
  displayName: string;
  enabled: boolean;
  leadMinutes: number;
  channels: {
    WEB: boolean;
    ZALO: boolean;
    EMAIL: boolean;
    FACEBOOK: boolean;
  };
  zaloPhone?: string;
  email?: string;
  facebookPsid?: string;
  updatedAt: string;
}

export interface ClassCheckInRecord {
  id: string;
  date: string;
  slotId: string;
  centerClass: string;
  subject?: string;
  room: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  checkedInAt: string;
}

export interface ReminderDispatchLog {
  id: string;
  sentAt: string;
  slotId: string;
  slotLabel: string;
  recipientName: string;
  recipientRole: UserRole;
  channel: NotificationChannel;
  status: 'SENT' | 'QUEUED_WEBHOOK' | 'SIMULATED' | 'FAILED';
  detail: string;
}

export interface FanpagePost {
  id: string;
  date: string;
  type: 'REEL' | 'ADMISSIONS' | 'STRATEGY';
  tagLabel: string;
  title: string;
  summary: string;
  viewsLabel?: string;
  url: string;
  thumbnailUrl: string;
}

export interface ArchivedStudentRecord {
  id: string;
  originalId: string;
  code: string;
  fullName: string;
  centerClass: string;
  parentName: string;
  parentPhone: string;
  archivedAt: string;
  archivedBy: string;
  reason?: string;
  preservedScoresCount: number;
  preservedTuitionCount: number;
  snapshot: Student;
}

export interface ArchivedTeacherRecord {
  id: string;
  originalId: string;
  name: string;
  shortName: string;
  teacherGroup: TeacherGroup;
  subjects: string[];
  archivedAt: string;
  archivedBy: string;
  reason?: string;
  removedTimetableSlotsCount: number;
  snapshot: Teacher;
}

export interface EditorialArticle {
  id: string;
  title: string;
  slug: string;
  category: string;
  pillar?: 1 | 2 | 3 | 4 | 5 | 6;
  orderNum?: number;
  brandCoverCode?: string;
  coverR2Key?: string;
  linkedCourseId?: string;
  linkedModule?: string;
  excerpt: string;
  coverImageUrl?: string;
  contentHtml?: string;
  contentMd?: string;
  authorName: string;
  authorEmail?: string;
  status: 'DRAFT' | 'PUBLISHED';
  featured: boolean;
  readTimeMinutes?: number;
  isSummaryOnly?: boolean;
  createdAt?: string;
  updatedAt: string;
  publishedAt?: string;
}

export type ReusableBlockCategory =
  | 'CONTACT'
  | 'SCHEDULE'
  | 'TUITION_OFFER'
  | 'CTA'
  | 'PARENT_NOTE'
  | 'CUSTOM';

export interface ReusableContentBlock {
  id: string;
  name: string;
  category: ReusableBlockCategory;
  description: string;
  htmlContent: string;
  isSystemDefault?: boolean;
  updatedAt: string;
  updatedBy?: string;
}

export type BannerCategory = 'ADMISSIONS' | 'HOLIDAY' | 'URGENT';
export type BannerPlacement = 'TOP_BAR' | 'HERO_SPOTLIGHT' | 'MID_PAGE' | 'POPUP';
export type BannerAudience = 'ALL' | 'NEW_CUSTOMER' | 'PARENT' | 'TEACHER_STUDENT';
export type BannerLayoutStyle = 'SPLIT_IMAGE' | 'FULL_BG' | 'CENTER_CARD' | 'SLIM_STRIP';

export interface PromoBanner {
  id: string;
  templateKey: string;
  category: BannerCategory;
  kicker: string;
  headline: string;
  subheadline: string;
  ctaLabel: string;
  ctaHref: string;
  imageUrl?: string;
  bgStart: string;
  bgEnd: string;
  accentColor: string;
  textColor: string;
  layoutStyle: BannerLayoutStyle;
  textAlign: 'left' | 'center';
  fontSizeScale: number;
  overlayOpacity: number;
  borderStyle: 'NONE' | 'CLEAN' | 'FESTIVE';
  placement: BannerPlacement;
  audience: BannerAudience;
  startDate?: string;
  endDate?: string;
  active: boolean;
  priority: number;
  updatedAt: string;
  updatedBy?: string;
}

export type TimetableSpecialBlockType = 'NGHI' | 'PHU_DAO' | 'KIEM_TRA' | 'SU_KIEN' | 'CUSTOM';
export type TimetableSpecialBlockFontFamily = 'SANS' | 'DISPLAY' | 'SERIF' | 'MONO';

export interface TimetableSpecialBlock {
  id: string;
  templateKey?: string;
  blockType: TimetableSpecialBlockType;
  title: string;
  subtitle?: string;
  shiftKeys: string[];
  targetClasses: string[];
  bgColor: string;
  borderColor: string;
  textColor: string;
  accentColor: string;
  borderWidth: 1 | 2 | 3;
  borderStyle: 'solid' | 'dashed' | 'double';
  fontFamily: TimetableSpecialBlockFontFamily;
  fontSize: 'SM' | 'MD' | 'LG';
  fontWeight: 'SEMIBOLD' | 'BOLD' | 'EXTRABOLD';
  priority: number;
  active: boolean;
  updatedAt: string;
  updatedBy?: string;
}

export interface ProgressReport {
  id: string;
  shareToken: string;
  studentId: string;
  studentName: string;
  studentCode: string;
  centerClass: string;
  periodLabel: string;
  attendancePresent: number;
  attendanceLate: number;
  attendanceAbsent: number;
  avgScore: number | null;
  scoreTrendDelta: number | null;
  quickTags: string[];
  teacherComment: string;
  homeworkSummary: string;
  tuitionStatusLabel: string;
  createdBy: string;
  createdAt: string;
  parentViewedAt?: string;
  parentViewCount: number;
}

export interface HomeworkSubmission {
  studentId: string;
  studentName: string;
  studentCode?: string;
  status: 'NOT_STARTED' | 'SUBMITTED' | 'NEEDS_REVIEW' | 'COMPLETED';
  score?: number;
  weakTopics?: string[];
  tutorNote?: string;
  updatedAt?: string;
}

export interface HomeworkAssignment {
  id: string;
  title: string;
  centerClass: string;
  subject: string;
  dueDate: string;
  examId?: string;
  description: string;
  assignedBy: string;
  assignedByRole: UserRole;
  createdAt: string;
  status: 'OPEN' | 'CLOSED';
  submissions: HomeworkSubmission[];
}

export interface AutoBackupEntry {
  key: string;
  filename: string;
  createdAt: string;
  sizeBytes: number;
  storage: 'R2' | 'LOCAL';
  checksumSha256?: string;
}

export type PedagogicalNoteType = 'PRAISE' | 'CRITIQUE' | 'REMEDIAL';

export interface StudentPedagogicalNote {
  id: string;
  studentId: string;
  studentCode: string;
  studentName: string;
  centerClass: string;
  grade: number;
  subject: string;
  type: PedagogicalNoteType;
  /** Mức độ ưu tiên hỗ trợ bổ túc */
  priority?: 'NORMAL' | 'HIGH';
  /** Nội dung khen thưởng / phê bình / nhận xét chi tiết */
  content: string;
  /** Kiến thức còn yếu cần GV Trả kiểm bài tập trung kèm ở buổi tự học gần nhất */
  weakTopic?: string;
  /** Hướng dẫn kèm bù cụ thể từ GV Bộ môn */
  remedialPlan?: string;
  authorTeacherId?: string;
  authorName: string;
  authorRole: UserRole;
  createdAt: string;
  /** Trạng thái đã được GV Trả kiểm bài hỗ trợ bổ túc xong */
  resolvedByTutor?: boolean;
  resolvedByName?: string;
  resolvedAt?: string;
  tutorFollowupNote?: string;
}

export type TeacherResourceCategory =
  | 'EXAM_PAPER'
  | 'WORKSHEET'
  | 'LECTURE_SLIDE'
  | 'REMEDIAL_GUIDE'
  | 'OTHER';

export interface TeacherResourceContribution {
  id: string;
  title: string;
  category: TeacherResourceCategory;
  subject: string;
  grade?: number;
  centerClass?: string;
  description?: string;
  sourceType: 'GOOGLE_DRIVE' | 'UPLOAD' | 'LINK';
  fileUrl: string;
  driveFileId?: string;
  mimeType?: string;
  contributorTeacherId?: string;
  contributorName: string;
  contributorEmail?: string;
  status: 'PUBLISHED' | 'PENDING';
  createdAt: string;
}

export type CommunityModerationStatus = 'PUBLISHED' | 'PENDING' | 'REJECTED';

export interface CommunityComment {
  id: string;
  postId: string;
  authorName: string;
  authorRole: UserRole | 'GUEST';
  authorEmail?: string;
  authorClassLabel?: string;
  content: string;
  status: CommunityModerationStatus;
  flaggedTerms?: string[];
  moderationReason?: string;
  moderatedBy?: string;
  moderatedAt?: string;
  createdAt: string;
}

export interface CommunityPost {
  id: string;
  authorTeacherId?: string;
  authorName: string;
  authorRole: UserRole;
  authorGroupLabel?: string;
  centerClass: string;
  groupLabel?: string;
  subject?: string;
  title: string;
  content: string;
  moodTag: 'PROUD' | 'ENCOURAGE' | 'ACTIVITY' | 'MILESTONE';
  imageUrls: string[];
  likesCount: number;
  likedByKeys?: string[];
  sharesCount: number;
  status: CommunityModerationStatus;
  flaggedTerms?: string[];
  moderationReason?: string;
  moderatedBy?: string;
  moderatedAt?: string;
  comments: CommunityComment[];
  createdAt: string;
}

export interface CommunityModerationConfig {
  autoApproveTeacherPosts: boolean;
  autoApproveStudentComments: boolean;
  autoApproveParentComments: boolean;
  blockExternalLinksInComments: boolean;
  minPostLength: number;
  customBlockedKeywords: string[];
  customAllowedPhrases: string[];
  updatedBy?: string;
  updatedAt?: string;
}

export interface GmailAccessBackupEntry {
  studentId: string;
  studentCode: string;
  fullName: string;
  grade: number;
  centerClass: string;
  studentPhone?: string;
  studentEmail?: string;
  parentName: string;
  parentPhone: string;
  parentZalo: string;
  parentEmails: string[];
  accessStatus?: StudentAccessStatus;
  allowPersonalGmailOverride?: boolean;
}

export interface GmailAccessBackupSnapshot {
  id: string;
  label: string;
  createdAt: string;
  createdBy: string;
  totalStudents: number;
  totalLinkedGmails: number;
  entries: GmailAccessBackupEntry[];
}

export interface TimetableChangeAck {
  id: string;
  eventId: string;
  userId: string;
  userName: string;
  userRole: UserRole;
  studentId?: string;
  ackedAt: string;
}

export interface SchoolScheduleItem {
  id: string;
  studentId: string;
  studentName: string;
  dayOfWeek: number; // 2 (Mon) .. 7 (Sat)
  /** Buổi học chính khóa tại trường (Sáng / Chiều) */
  session?: 'SANG' | 'CHIEU';
  /** Tiết học trong buổi (1..5) */
  lessonPeriod?: 1 | 2 | 3 | 4 | 5;
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  subject: string;
  room?: string;
  kind: 'CLASS' | 'EXAM';
  examDate?: string; // YYYY-MM-DD
  note?: string;
  sourcePhotoUrl?: string;
  conflictWithSlotId?: string;
  conflictNote?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface ExamAssignmentSubmission {
  studentId: string;
  studentName: string;
  score: number;
  totalQuestions: number;
  correctCount: number;
  missedQuestionIds: string[];
  submittedAt: string;
}

export interface ClassExamAssignment {
  id: string;
  examId: string;
  examTitle: string;
  subject: string;
  grade: number;
  targetClass: string;
  dueDate: string; // YYYY-MM-DD
  assignedBy: string;
  assignedAt: string;
  note?: string;
  sourceType?: 'LIBRARY' | 'CAMERA_AI_DIGITIZED';
  submissions: ExamAssignmentSubmission[];
}

export interface Timeline360Item {
  id: string;
  timestamp: string;
  category: 'SCORE' | 'EXAM' | 'TIMETABLE' | 'ATTENDANCE' | 'NOTE' | 'SCHOOL_EXAM';
  priority: 'URGENT' | 'NORMAL';
  title: string;
  detail: string;
  actor?: string;
  badgeText?: string;
  mediaUrl?: string;
}

export type VisionAnalysisMode = 'SCORE_PAPER' | 'EXAM_DIGITIZE' | 'SCHOOL_TIMETABLE';

export type TrialLeadStatus = 'NEW' | 'CALLED_ZALO' | 'TEST_BOOKED' | 'ENROLLED' | 'ARCHIVED';
export type UnifiedLeadStatus = 'NEW' | 'CONTACTED' | 'TEST_SCHEDULED' | 'ENROLLED' | 'ARCHIVED';

export interface UnifiedLeadRecord {
  id: string;
  trackingCode: string;
  source: string;
  applicantRole: 'PARENT' | 'STUDENT';
  parentName: string;
  studentName: string;
  phone: string;
  phoneDigits: string;
  grade: number;
  level: EducationLevel;
  school: string;
  campus: 'CS1' | 'CS2';
  courseId: string;
  selectedSubjects: string[];
  hasBoarding: boolean;
  hasShuttle: boolean;
  annualPrepaid: boolean;
  siblingCount: number;
  estimatedMonthlyFee: number;
  estimatedTotalFee: number;
  preferredTestSlot: string;
  peConflictNote: string;
  note: string;
  status: UnifiedLeadStatus;
  convertedStudentId: string;
  createdAt: string;
  updatedAt: string;
}

export interface TrialLeadRecord {
  id: string;
  trackingCode: string;
  createdAt: string;
  updatedAt?: string;
  source: 'ESTIMATOR_30S' | 'AI_ADVISOR' | 'HERO_FORM' | 'MANUAL';
  parentOrStudentName: string;
  phone: string;
  school: string;
  level: EducationLevel;
  levelLabel: string;
  grade?: number;
  subjectCount?: number;
  selectedSubjects?: string[];
  hasBoarding?: boolean;
  hasShuttle?: boolean;
  annualPrepaid?: boolean;
  siblingCount?: number;
  estimatedMonthlyFee?: number;
  estimatedTotalFee?: number;
  note?: string;
  status: TrialLeadStatus;
  unifiedStatus?: UnifiedLeadStatus;
  courseId?: string;
  campus?: string;
  preferredTestSlot?: string;
  peConflictNote?: string;
  convertedStudentId?: string;
  isUnifiedD1?: boolean;
  staffNote?: string;
  assignedBy?: string;
}

export type MakeupRequestStatus = 'PENDING' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED';

export interface MakeupClassRequest {
  id: string;
  createdAt: string;
  updatedAt?: string;
  studentId: string;
  studentCode: string;
  studentName: string;
  centerClass: string;
  parentPhone?: string;
  absenceDate: string; // YYYY-MM-DD
  makeupDate: string; // YYYY-MM-DD
  makeupShift: string; // default "Ca tối 17h30–19h00"
  reason: 'TRUNG_THE_DUC' | 'BAN_VIEC_GIA_DINH' | 'SUC_KHOE' | 'KHAC';
  reasonLabel: string;
  note?: string;
  status: MakeupRequestStatus;
  assignedRoom?: string;
  assignedTeacherName?: string;
  confirmedBy?: string;
}

export interface DailyStudyChecklistItem {
  id: string;
  date: string; // YYYY-MM-DD
  studentId: string;
  studentName: string;
  centerClass: string;
  subject: string;
  taskTitle: string;
  studentDone: boolean;
  studentDoneAt?: string;
  teacherVerified: boolean;
  teacherVerifiedBy?: string;
  teacherVerifiedAt?: string;
  teacherNote?: string;
}

export type QuickReviewMark = 'THUOC_BAI' | 'CAN_KEM_THEM' | 'VANG';

export type SchoolSubjectCode =
  | 'TOAN'
  | 'VAN'
  | 'ANH'
  | 'KHTN'
  | 'SU_DIA'
  | 'TIN'
  | 'CONG_NGHE'
  | 'GDCD'
  | 'GDTC'
  | 'NGHE_THUAT'
  | 'DIA_PHUONG'
  | 'TRAI_NGHIEM';

export type SchoolEvalType = 'NUMERIC' | 'QUALITATIVE';
export type SchoolScoreSemester = 'HK1' | 'HK2';
export type SchoolScoreSourcePriority = 'SCHOOL_OCR' | 'TEACHER_MANUAL' | 'EXCEL_IMPORT';

export interface SchoolScoreRecord {
  id: string;
  studentId: string;
  studentCode: string;
  studentName: string;
  centerClass: string;
  academicYear: string; // e.g. '2026-2027'
  semester: SchoolScoreSemester;
  schoolClass: string; // e.g. '6A10', '9A5'
  subjectCode: SchoolSubjectCode;
  evalType: SchoolEvalType;
  /** Numeric scores formatted as strings or numbers, or qualitative marks ('Đ' | 'CĐ'), max 6 */
  dgtx: string[];
  gkVal: string | null;
  ckVal: string | null;
  /** Official Circular 22 TBM (null if CK missing); provisionalTbm holds early trend */
  tbmVal: string | null;
  provisionalTbm?: string | null;
  tbmIsProvisional: boolean;
  sourcePriority: SchoolScoreSourcePriority;
  verificationStatus?: 'VERIFIED' | 'PENDING_VERIFY';
  teacherNote?: string;
  hasConflict: boolean;
  conflictSummary?: string;
  evidenceR2Key?: string;
  evidenceImageUrl?: string;
  ocrConfidence?: number;
  updatedAt: string;
  updatedBy?: string;
}

export interface CenterPracticeScoreRecord {
  id: string;
  studentId: string;
  studentCode: string;
  subjectCode: SchoolSubjectCode;
  examLibraryId?: string;
  examTitle?: string;
  score: number;
  aiMistakeTags: string[];
  teacherNote?: string;
  testedAt: string;
}

export interface SchoolScorePayloadSnapshot {
  dgtx: string[];
  gkVal: string | null;
  ckVal: string | null;
  tbmVal: string | null;
}

export interface SchoolScoreAuditLog {
  id: string;
  schoolScoreId: string;
  studentId: string;
  studentCode: string;
  studentName: string;
  subjectCode: SchoolSubjectCode;
  semester: SchoolScoreSemester;
  oldSource: SchoolScoreSourcePriority;
  oldPayload: SchoolScorePayloadSnapshot;
  newSource: SchoolScoreSourcePriority;
  newPayload: SchoolScorePayloadSnapshot;
  diffFields: string[];
  evidenceImageUrl?: string;
  resolvedBy?: string;
  resolvedAt?: string;
  createdAt: string;
}

export type InterventionTriggerReason = 'BELOW_5' | 'DROP_1_5';
export type InterventionAlertStatus = 'OPEN' | 'ASSIGNED_TO_TRA_BAI' | 'COMPLETED';

export interface InterventionAlertRecord {
  id: string;
  studentId: string;
  studentCode: string;
  studentName: string;
  centerClass: string;
  schoolClass: string;
  subjectCode: SchoolSubjectCode;
  triggerReason: InterventionTriggerReason;
  triggerScore: number;
  previousScore?: number;
  suggestedExamId?: string;
  suggestedExamTitle?: string;
  suggestedPrepId?: string;
  suggestedPrepTitle?: string;
  checklistItemId?: string;
  status: InterventionAlertStatus;
  assignedTeacherId?: string;
  assignedTeacherName?: string;
  note?: string;
  createdAt: string;
  updatedAt?: string;
}

export type SessionDiscrepancyType =
  | 'NEW_SUBJECT'
  | 'PROGRESSIVE_ADD'
  | 'VALUE_MODIFIED'
  | 'VALUE_REMOVED'
  | 'UNCHANGED';

export interface SessionCellDiscrepancy {
  subjectCode: SchoolSubjectCode;
  subjectName: string;
  field: 'dgtx' | 'gk' | 'ck';
  changeType: 'PROGRESSIVE_ADD' | 'VALUE_MODIFIED' | 'VALUE_REMOVED';
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  previousValue: string;
  incomingValue: string;
  message: string;
}

export interface SubjectSessionDiff {
  subjectCode: SchoolSubjectCode;
  subjectName: string;
  evalType: SchoolEvalType;
  status: SessionDiscrepancyType;
  severity: 'NONE' | 'INFO' | 'WARNING' | 'CRITICAL';
  previousSnapshot: SchoolScorePayloadSnapshot | null;
  incomingSnapshot: SchoolScorePayloadSnapshot;
  cellDiffs: SessionCellDiscrepancy[];
  summary: string;
}

export interface GradebookUploadSessionRecord {
  id: string;
  sessionNumber: number;
  studentId: string;
  studentCode: string;
  studentName: string;
  centerClass: string;
  academicYear: string;
  semester: SchoolScoreSemester;
  uploadedBy: string;
  uploaderRole: UserRole;
  ocrProvider: 'GEMINI_VISION' | 'CLIENT_TESSERACT' | 'STRUCTURED_TEXT' | 'MANUAL_EDIT';
  confidenceOverall: number;
  evidenceImageUrls: string[];
  evidenceR2Keys: string[];
  detectedStudentName?: string;
  detectedClass?: string;
  detectedAcademicYear?: string;
  identityMatched: boolean;
  identityWarning?: string;
  subjectsSubmitted: number;
  addedCount: number;
  progressiveCount: number;
  modifiedCount: number;
  removedCount: number;
  unchangedCount: number;
  discrepancyCount: number;
  hasDiscrepancies: boolean;
  status: 'CLEAN' | 'HAS_DISCREPANCIES' | 'RESOLVED' | 'KEEP_PREVIOUS';
  subjectDiffs: SubjectSessionDiff[];
  createdAt: string;
  resolvedBy?: string;
  resolvedAt?: string;
  resolutionNote?: string;
}

export interface PendingGradebookUploadRecord {
  id: string;
  studentId: string;
  studentCode: string;
  studentName: string;
  academicYear: string;
  semester: SchoolScoreSemester;
  evidenceR2Key: string;
  evidenceImageUrl: string;
  confidenceOverall: number;
  detectedStudentName?: string;
  detectedClass?: string;
  reason: 'LOW_CONFIDENCE' | 'VISION_UNAVAILABLE' | 'NAME_MISMATCH';
  status: 'NEEDS_MANUAL_REVIEW' | 'RESOLVED';
  createdAt: string;
  resolvedBy?: string;
  resolvedAt?: string;
}

export interface DatabaseState {
  courses: CoursePackage[];
  siteConfigOverrides?: Partial<SiteConfig>;
  campuses?: CampusInfo[];
  schools?: SchoolInfo[];
  centerClasses?: CenterClassConfig[];
  reviewGroups?: ReviewGroup[];
  rooms: Room[];
  teachers: Teacher[];
  teacherLeaves: TeacherLeave[];
  families: FamilyProfile[];
  students: Student[];
  archivedStudents?: ArchivedStudentRecord[];
  archivedTeachers?: ArchivedTeacherRecord[];
  timetable: TimetableSlot[];
  timetableSpecialBlocks?: TimetableSpecialBlock[];
  timetableChangeAcks?: TimetableChangeAck[];
  schoolSchedules?: SchoolScheduleItem[];
  classExamAssignments?: ClassExamAssignment[];
  scores: ScoreRecord[];
  examArchives?: ExamArchiveItem[];
  scoreAuditLogs?: ScoreSubmissionAuditLog[];
  schoolScores?: SchoolScoreRecord[];
  centerPracticeScores?: CenterPracticeScoreRecord[];
  schoolScoreAuditLogs?: SchoolScoreAuditLog[];
  gradebookUploadSessions?: GradebookUploadSessionRecord[];
  interventionAlerts?: InterventionAlertRecord[];
  pendingGradebookUploads?: PendingGradebookUploadRecord[];
  attendance: AttendanceRecord[];
  tuition: TuitionRecord[];
  expenses: ExpenseRecord[];
  exams: NationalExam[];
  tickets: FeedbackTicket[];
  notifications: AppNotification[];
  socialChannels: SocialChannelConfig[];
  socialPosts: SocialActivityPost[];
  editorialArticles?: EditorialArticle[];
  reusableBlocks?: ReusableContentBlock[];
  promoBanners?: PromoBanner[];
  notificationConfig: NotificationSystemConfig;
  notificationPrefs: UserNotificationPreference[];
  classCheckins: ClassCheckInRecord[];
  reminderDispatchLogs: ReminderDispatchLog[];
  printTemplates?: PrintTemplate[];
  progressReports?: ProgressReport[];
  homeworkAssignments?: HomeworkAssignment[];
  pedagogicalNotes?: StudentPedagogicalNote[];
  teacherResources?: TeacherResourceContribution[];
  communityPosts?: CommunityPost[];
  communityModerationConfig?: CommunityModerationConfig;
  gmailAccessBackups?: GmailAccessBackupSnapshot[];
  roleInvites?: RoleInviteDoc[];
  registeredUsers?: UserProfileDoc[];
  reconciledTxRefs?: string[];
  timetableUpdatedAt?: string;
  timetableVersion?: number;
  timetableChanges?: TimetableChangeEvent[];
  authPolicy?: AuthPolicy;
  levelVisibility?: EducationLevelVisibilityConfig;
  subjectCatalog?: string[];
  auditLogs?: AccessAuditLog[];
  adminPasscodeHash?: string;
  stateVersion?: number;
  productionMode?: boolean;
  productionActivatedAt?: string;
  trialLeads?: TrialLeadRecord[];
  makeupRequests?: MakeupClassRequest[];
  studyChecklists?: DailyStudyChecklistItem[];
  pricingRules?: PricingRulesConfig;
  lessonPreps?: LessonPrepRecord[];
  dynamicTokensUpdatedAt?: string;
  masterCatalogSeeded?: boolean;
  examStudioState?: {
    templates?: unknown[];
    printTemplates?: unknown[];
    assignments?: unknown[];
    licenses?: Record<string, unknown>;
    folders?: unknown[];
    resources?: unknown[];
  };
}

export interface MediaUploadResult {
  url: string;
  key: string;
  mimeType: string;
  sizeBytes: number;
  storage: 'R2' | 'LOCAL';
}
