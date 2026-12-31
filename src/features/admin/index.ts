/** Public API of the admin feature. */
export {
  moderateProduct,
  rejectSeller,
  revealInquiryPhone,
  revealUserPhone,
  setSellerStatus,
  setUserRole,
  verifySeller,
} from "./actions";
export {
  findAdminUsers,
  getAdminInquiry,
  getAdminProduct,
  getAdminSeller,
  getAdminUserCard,
  listAdminAudit,
  listAdminCities,
  listAdminContent,
  listAdminInquiries,
  listAdminSellers,
  listPendingApplications,
} from "./lib/repository";
export type {
  AdminAuditFilters,
  AdminAuditRow,
  AdminContentFilters,
  AdminInquiryDetail,
  AdminInquiryFilters,
  AdminInquiryRow,
  AdminProductDetail,
  AdminProductRow,
  AdminSellerDetail,
  AdminSellerFilters,
  AdminSellerRow,
  AdminUserCard,
  AdminUserSearchRow,
  ApplicationSummary,
} from "./lib/repository";
export {
  ADMIN_PAGE_SIZE,
  AUDIT_ACTION_PREFIXES,
  AUDIT_PAGE_SIZE,
  ROLE_LABELS,
  ROLE_VALUES,
  cleanSearch,
  formatDateRu,
  formatMoscow,
  maskPhone,
  moscowDayRange,
  parseAdminPage,
  shortId,
  safeExternalUrl,
} from "./lib/presentation";
export type { AdminActionState } from "./lib/state";
export { decideVerification } from "./lib/transitions";
export type { VerificationDecision } from "./lib/transitions";
export { ActionForm } from "./ui/action-form";
export { CopyTextButton } from "./ui/copy-text";
export { AdminNav } from "./ui/admin-nav";
export { StageBadge } from "./ui/stage-badge";

export { moderateReview } from "./review-actions";
