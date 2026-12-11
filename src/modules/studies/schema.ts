import * as z from "zod";
import {
  optionalDate,
  optionalInt,
  optionalText,
  optionalUrl,
  requiredDate,
  requiredId,
  requiredText,
} from "@/lib/zod-helpers";

export const InstitutionSchema = z.object({
  name: requiredText(150, "Name"),
  shortName: optionalText(30, "Short name"),
  country: optionalText(80, "Country"),
  website: optionalUrl("Website"),
});
export type InstitutionInput = z.infer<typeof InstitutionSchema>;
export const INSTITUTION_FIELDS = ["name", "shortName", "country", "website"] as const;

export const PROGRAM_STATUSES = ["ACTIVE", "PAUSED", "COMPLETED", "WITHDRAWN"] as const;
export type ProgramStatus = (typeof PROGRAM_STATUSES)[number];
export const PROGRAM_STATUS_LABELS: Record<ProgramStatus, string> = {
  ACTIVE: "Studying now",
  PAUSED: "Paused",
  COMPLETED: "Completed",
  WITHDRAWN: "Withdrawn",
};

export const ProgramSchema = z
  .object({
    institutionId: requiredId,
    name: requiredText(150, "Program name"),
    degreeType: optionalText(40, "Degree"),
    faculty: optionalText(150, "Faculty or school"),
    department: optionalText(150, "Department"),
    yearOfStudy: optionalInt("Year of study", 1, 10),
    cohort: optionalText(60, "Batch or cohort"),
    status: z.enum(PROGRAM_STATUSES, { error: "Please choose a status." }),
    startDate: optionalDate("Start date"),
    expectedEndDate: optionalDate("Expected end date"),
  })
  .refine((p) => !p.startDate || !p.expectedEndDate || p.expectedEndDate >= p.startDate, {
    error: "Expected end date must be on or after the start date.",
    path: ["expectedEndDate"],
  });
export type ProgramInput = z.infer<typeof ProgramSchema>;
export const PROGRAM_FIELDS = [
  "institutionId",
  "name",
  "degreeType",
  "faculty",
  "department",
  "yearOfStudy",
  "cohort",
  "status",
  "startDate",
  "expectedEndDate",
] as const;

export const AcademicYearSchema = z
  .object({
    programId: requiredId,
    label: requiredText(30, "Label"),
    yearOfStudy: optionalInt("Year of study", 1, 10),
    startDate: requiredDate("Start date"),
    endDate: requiredDate("End date"),
  })
  .refine((y) => y.endDate >= y.startDate, { error: "End date must be on or after the start date.", path: ["endDate"] });
export type AcademicYearInput = z.infer<typeof AcademicYearSchema>;
export const ACADEMIC_YEAR_FIELDS = ["programId", "label", "yearOfStudy", "startDate", "endDate"] as const;
