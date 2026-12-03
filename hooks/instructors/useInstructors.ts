import { useQuery } from "@tanstack/react-query";
import { useActiveBranch } from "@/components/branches/active-branch-provider";
import {
  useReadOnlySelect,
  type ActionMask,
} from "@/hooks/auth/useReadOnly";
import {
  fetchInstructor,
  fetchInstructorCandidates,
  fetchInstructors,
  fetchMyInstructorProfile,
} from "@/lib/api/instructors";
import { queryKeys } from "@/shared/constants/query-keys";
import type {
  InstructorDetail,
  InstructorList,
  InstructorProfileState,
} from "@/types/instructor";

// Read-only mode (suspended school) switches the per-item action flags off.
const maskList = (data: InstructorList, mask: ActionMask) =>
  data.items.map(mask);
const maskDetail = (detail: InstructorDetail, mask: ActionMask) => mask(detail);

/** Instructors of the tab's active branch; refetches when the branch changes. */
export const useInstructors = (
  status: InstructorProfileState | null,
  enabled = true,
) => {
  const { branchId, isReady } = useActiveBranch();
  const select = useReadOnlySelect(maskList);
  return useQuery({
    queryKey: queryKeys.instructors.list(branchId ?? "", status),
    queryFn: () => fetchInstructors(branchId as string, status),
    enabled: enabled && isReady,
    select,
  });
};

/** Active-branch staff without a profile whose profile the user may create. */
export const useInstructorCandidates = (enabled: boolean) => {
  const { branchId, isReady } = useActiveBranch();
  return useQuery({
    queryKey: queryKeys.instructors.candidates(branchId ?? ""),
    queryFn: () => fetchInstructorCandidates(branchId as string),
    enabled: enabled && isReady,
    select: (data) => data.items,
    // Fresh each time the picker opens.
    staleTime: 0,
  });
};

/** One person's instructor view; 404 means no profile and not an INSTRUCTOR. */
export const useInstructor = (userId: string | null) => {
  const select = useReadOnlySelect(maskDetail);
  return useQuery({
    queryKey: queryKeys.instructors.detail(userId ?? ""),
    queryFn: () => fetchInstructor(userId as string),
    select,
    enabled: Boolean(userId),
  });
};

/** The signed-in user's own profile (SETUP_REQUIRED when none). */
export const useMyInstructorProfile = (enabled = true) => {
  const select = useReadOnlySelect(maskDetail);
  return useQuery({
    queryKey: queryKeys.instructors.mine,
    queryFn: fetchMyInstructorProfile,
    select,
    enabled,
  });
};
