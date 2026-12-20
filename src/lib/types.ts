export type AttendanceStatus = "present" | "absent";

export type StudentRow = {
  id: number;
  name: string;
  rollNo: string;
  className: string;
  email: string | null;
  thumbnail: string | null;
  samples: number;
  createdAt: string;
};

export type AttendanceRow = {
  id: number | null;
  studentId: number;
  name: string;
  rollNo: string;
  className: string;
  thumbnail: string | null;
  day: string;
  markedAt: string | null;
  status: AttendanceStatus;
  confidence: number | null;
  method: string;
};

export type DashboardStats = {
  day: string;
  totalStudents: number;
  present: number;
  absent: number;
  attendanceRate: number;
  totalSamples: number;
  recentLogs: {
    id: number;
    label: string;
    distance: number | null;
    outcome: string;
    device: string;
    createdAt: string;
  }[];
  weekly: { day: string; present: number; absent: number }[];
};

export type LabeledDescriptor = {
  studentId: number;
  name: string;
  rollNo: string;
  descriptors: number[][];
};
