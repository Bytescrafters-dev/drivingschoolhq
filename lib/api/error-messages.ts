import { ApiError } from "@/lib/api/client";

const MESSAGES: Record<string, string> = {
  INVALID_CREDENTIALS: "Incorrect DS code, email or password.",
  TENANT_CLOSED:
    "This driving school's account has been closed. Contact DrivingSchoolHQ support.",
  TOO_MANY_REQUESTS: "Too many attempts. Wait a minute and try again.",
  CURRENT_PASSWORD_INCORRECT: "Your current password is incorrect.",
  PASSWORD_REUSED: "Choose a password different from your current one.",
  TENANT_PERMISSION_DENIED: "You don't have permission to do this.",
  TENANT_SUSPENDED:
    "Your school's access is suspended. You can view your data, but changes are blocked.",
  SESSION_EXPIRED: "Your session has expired. Please log in again.",
  BRANCH_NOT_FOUND: "This branch doesn't exist or you can't access it.",
  BRANCH_NAME_TAKEN: "A branch with this name already exists.",
  BRANCH_CLOSED: "This branch is closed.",
  BRANCH_ALREADY_CLOSED: "This branch is already closed.",
  BRANCH_NOT_CLOSED: "This branch is already open.",
  LAST_ACTIVE_BRANCH: "A school must keep at least one active branch.",
  PLAN_LIMIT_REACHED:
    "Your plan's limit is reached. Contact DrivingSchoolHQ to upgrade.",
  INVALID_PHONE: "Enter a valid Sri Lankan phone number.",
  BRANCH_ACCESS_DENIED: "You no longer have access to this branch.",
  NO_ACTIVE_BRANCH:
    "None of your branches is open right now. Ask your school owner or admin.",
  STAFF_NOT_FOUND: "This staff member doesn't exist or you can't access them.",
  STAFF_MANAGEMENT_DENIED: "You can't change this person.",
  CANNOT_MANAGE_SELF: "Use My profile to change your own account.",
  ROLE_NOT_ASSIGNABLE: "You can't assign that role.",
  BRANCH_ACCESS_NOT_GRANTABLE: "You can't grant access to that branch.",
  BRANCH_SELECTION_INVALID:
    "Check the branch selection: choose at least one open branch and a default among them.",
  TENANT_USER_EMAIL_TAKEN: "Someone in your school already uses this email.",
  TENANT_USER_NIC_TAKEN: "Someone in your school already has this NIC.",
  INVALID_NIC: "Enter a valid NIC (9 digits with V or X, or 12 digits).",
  STAFF_ALREADY_DISABLED: "This person is already disabled.",
  STAFF_ALREADY_ACTIVE: "This person is already active.",
  PHONE_REQUIRED: "The owner must keep a phone number.",
  INVALID_LICENCE_DATES: "Expiry must be after the issue date.",
  UNKNOWN_VEHICLE_CLASS:
    "One of the vehicle classes isn't recognised. Reload and try again.",
  BRANCH_LICENCE_MISSING: "Add this branch's licence first.",
  INSTRUCTOR_MANAGEMENT_DENIED:
    "You can't change this person's instructor profile.",
  INSTRUCTOR_NOT_FOUND: "Instructor not found.",
  INSTRUCTOR_PROFILE_EXISTS: "This person already has an instructor profile.",
  INSTRUCTOR_PROFILE_MISSING: "This person has no instructor profile yet.",
  STAFF_DISABLED: "Enable this staff member first.",
  INVALID_REGISTRATION_NUMBER:
    "Enter it without the province, e.g. CAA-3250.",
  VEHICLE_REGISTRATION_TAKEN: "This registration number is already registered.",
  INVALID_DATE: "Enter a valid date.",
  ODOMETER_IN_FUTURE: "The reading can't be in the future.",
  ODOMETER_OUT_OF_ORDER: "The reading can't be dated before the latest one.",
  ODOMETER_DECREASE:
    "The reading is lower than the current odometer. Use Correct reading if it was wrong.",
  VEHICLE_NOT_FOUND: "Vehicle not found.",
  BRANCH_PROFILE_INCOMPLETE:
    "Add this branch's licence in the branch profile first.",
  VEHICLE_CLASS_NOT_OFFERED: "This branch doesn't offer that vehicle class.",
  VEHICLE_RETIRED: "This vehicle is retired. Reactivate it first.",
  VEHICLE_ALREADY_RETIRED: "This vehicle is already retired.",
  VEHICLE_NOT_RETIRED: "This vehicle is already active.",
  VEHICLE_ALREADY_IN_BRANCH: "The vehicle is already registered to that branch.",
  MAINTENANCE_IN_FUTURE: "Maintenance can't be dated in the future.",
  INVALID_NEXT_SERVICE:
    "The next service must be after this maintenance (later date, higher km).",
  INVALID_AMOUNT: "Enter an amount like 15000 or 15000.50.",
  MAINTENANCE_RECORD_NOT_FOUND:
    "This maintenance record changed. The history has been reloaded.",
  INVALID_BOOKING_PERIOD: "The end must be after the start.",
  BOOKING_IN_PAST: "The end has already passed. Choose a later end.",
  BOOKING_TIME_IN_FUTURE: "This time can't be in the future.",
  LOAN_TO_HOME_BRANCH: "A vehicle can't be lent to its own branch.",
  RATE_AMOUNT_REQUIRED: "Enter the rate amount.",
  INVALID_RATE: "A free rental can't have an amount.",
  RETURN_BEFORE_HANDOVER: "The return can't be before the handover.",
  VEHICLE_HOME_BRANCH_ONLY: "Only the vehicle's home branch can do this.",
  // DMT training vehicle certificate
  TRAINING_CERTIFICATE_ISSUED_IN_FUTURE: "The issue date can't be in the future.",
  TRAINING_CERTIFICATE_EXPIRY_BEFORE_ISSUE: "The expiry can't be before the issue date.",
  TRAINING_CERTIFICATE_INSPECTION_AFTER_ISSUE: "The inspection date can't be after the issue date.",
  TRAINING_CERTIFICATE_NOT_FOUND: "This certificate record wasn't found.",
  TRAINING_CERTIFICATE_STALE_VERSION: "Someone changed this certificate meanwhile. It's been reloaded: apply your change again.",
  TRAINING_CERTIFICATE_VOIDED: "This certificate record was voided. It's been reloaded.",
  CERTIFICATE_FILTER_CONFLICT: "That certificate filter combination isn't supported.",
  LOAN_NOT_FOUND: "Loan not found.",
  RENTAL_OUT_NOT_FOUND: "Rental not found.",
  RENTAL_IN_NOT_FOUND: "Rental not found.",
  VEHICLE_IN_USE: "Return the other booking first.",
  VEHICLE_NOT_USABLE: "Set the vehicle to Active first.",
  BOOKING_PERIOD_ENDED: "The planned end has passed. Move the end date first.",
  BOOKING_ALREADY_HANDED_OVER: "This booking has already been handed over.",
  BOOKING_NOT_HANDED_OVER: "This booking hasn't been handed over yet.",
  BOOKING_CLOSED: "This booking is completed or cancelled.",
  VEHICLE_HAS_OPEN_BOOKINGS: "Complete or cancel its loans and rentals first.",
  BRANCH_HAS_VEHICLE_BOOKINGS:
    "Return or cancel the loans to this branch first.",
  VEHICLE_NOT_TENANT_OWNED: "This isn't one of the school's own vehicles.",
  RENTAL_IN_NOT_OPEN: "This vehicle can only be changed during an open rental.",
  REGISTRATION_IS_FLEET_VEHICLE: "This is one of your own vehicles.",
  REGISTRATION_IS_RENTED_VEHICLE:
    "This number belongs to a vehicle the school rents in.",
  EXTERNAL_VEHICLE_CLASS_MISMATCH:
    "This vehicle is recorded with another class. Correct it on the vehicle first.",
  CONCURRENT_UPDATE: "Someone else just changed this — please try again.",
  RENTAL_AMOUNT_TOO_LARGE:
    "The rate gives an amount too large to store. Check the km, or enter the final amount.",
  CUSTOMER_IDENTITY_REQUIRED: "Enter a NIC or a passport number.",
  PASSPORT_COUNTRY_REQUIRED: "Choose the passport's country.",
  INVALID_CUSTOMER_IDENTITY: "Enter the full NIC or passport number.",
  INVALID_DATE_OF_BIRTH: "Enter a valid date of birth (not in the future).",
  DUPLICATE_DRIVING_CONDITION: "Each driving condition can be added once.",
  INVALID_CUSTOMER_FILTER: "That filter combination isn't supported.",
  CUSTOMER_NOT_FOUND: "Customer not found.",
  CUSTOMER_NIC_ALREADY_EXISTS: "This NIC is already registered.",
  CUSTOMER_PASSPORT_ALREADY_EXISTS: "This passport is already registered.",
  CUSTOMER_INACTIVE: "This customer is inactive. Reactivate them to make changes.",
  CUSTOMER_ALREADY_INACTIVE: "This customer is already inactive.",
  CUSTOMER_NOT_INACTIVE: "This customer is already active.",
  FILE_TYPE_NOT_ALLOWED: "Choose a JPEG or PNG photo under 5 MB.",
  FILE_TOO_LARGE: "Choose a JPEG or PNG photo under 5 MB.",
  FILE_SIZE_MISMATCH: "The upload didn't go through. Try again.",
  FILE_TYPE_MISMATCH: "The upload didn't go through. Try again.",
  FILE_NOT_FOUND: "The upload expired. Try again.",
  FILE_ALREADY_USED: "The upload didn't go through. Try again.",
  FILE_NOT_UPLOADED: "The upload hasn't finished yet. Try again.",
  PROFILE_PHOTO_NOT_SET: "This customer has no photo.",
  TOO_MANY_PENDING_UPLOADS:
    "Too many unfinished uploads. Try again later (they expire after 24 hours).",
  FILE_STORAGE_UNAVAILABLE: "Photo storage is temporarily unavailable. Try again.",
  STORAGE_UPLOAD_FAILED:
    "The photo couldn't be uploaded. Check your connection and try again.",
  APPLICATION_TYPE_NOT_AVAILABLE:
    "This application type is no longer offered. Choose another type.",
  APPLICATION_TYPE_VERSION_STALE:
    "Requirements were updated — please review them and save again.",
  VEHICLE_CLASS_NOT_ALLOWED_FOR_APPLICATION_TYPE:
    "A chosen class isn't allowed for this application type.",
  VEHICLE_CLASS_NOT_OFFERED_BY_BRANCH: "This branch doesn't offer a chosen class.",
  DUPLICATE_VEHICLE_CLASS: "Each class can be chosen once.",
  VEHICLE_CLASS_REQUIRED: "Choose at least one class.",
  EXISTING_LICENCE_NOT_APPLICABLE: "This application type doesn't record an existing licence.",
  INVALID_EXISTING_LICENCE:
    "Check the existing licence dates: none in the future, expiry after issue, each class once.",
  CUSTOMER_HAS_OPEN_APPLICATION:
    "This customer already has an open application in another branch.",
  APPLICATION_NOT_FOUND: "Application not found.",
  SCAN_CODE_INVALID: "That QR isn't a Student Training ID.",
  // Theory (written test) training
  THEORY_SESSION_NOT_FOUND: "This session no longer exists, or isn't yours to open.",
  SESSION_START_IN_PAST: "A new session can't start in the past.",
  SESSION_TIMES_INVALID: "The end must be after the start.",
  SESSION_NOT_SCHEDULED: "This session has started, ended or been cancelled. It has been reloaded.",
  SESSION_OVERDUE: "This session's time has passed. Reschedule or cancel it first.",
  SESSION_CAPACITY_BELOW_ENROLMENT: "More applicants are booked than the new capacity.",
  SESSION_CAPACITY_EXCEEDED: "This session is full.",
  TRAINER_NOT_ELIGIBLE:
    "That person can't train in this branch (inactive, not allowed to train, or no access to the branch).",
  TRAINER_SCHEDULE_CONFLICT: "The trainer has another session at that time.",
  TRAINER_ASSIGNMENT_LOCKED: "The trainer can't be changed once the session has started.",
  TRAINER_REQUIRED: "Assign a trainer first.",
  ASSIGNED_TRAINER_ONLY: "Only the assigned trainer can do this.",
  TRAINER_ALREADY_IN_SESSION: "You're already running another session. Complete it first.",
  APPLICATION_SCHEDULE_CONFLICT: "An applicant is booked into another session at that time.",
  DUPLICATE_ENROLMENT: "Already booked into this session.",
  APPLICATION_NOT_OPEN: "This application is closed.",
  THEORY_TRAINING_NOT_APPLICABLE:
    "Written test training isn't needed for this application, or the written test still needs confirming.",
  THEORY_TRAINING_ALREADY_COMPLETED: "Written test training is already complete. Reopen the stage first.",
  THEORY_TRAINING_NOT_COMPLETED: "Written test training isn't complete, so there's nothing to reopen.",
  BULK_ENROLMENT_FAILED: "Nobody was booked: some applicants can't join. See each one below.",
  PENDING_ATTENDANCE: "Some applicants have no attendance yet.",
  PARTICIPANT_NOT_ATTENDED: "Outcomes are only for applicants who attended.",
  OUTCOME_ALREADY_RECORDED: "An outcome is already recorded. Use a correction instead.",
  // Medical assessment
  MEDICAL_ASSESSMENT_DATE_IN_FUTURE: "The assessment date can't be in the future.",
  CERTIFICATE_ISSUE_DATE_IN_FUTURE: "The certificate issue date can't be in the future.",
  CERTIFICATE_DATES_INVALID: "The certificate expiry can't be before its issue date.",
  DUPLICATE_MEDICAL_RESTRICTION: "The same restriction is listed twice for a class.",
  MEDICAL_RESTRICTIONS_REQUIRED:
    "Each class reported fit with restrictions needs a restriction, or tick \"details to follow\".",
  MEDICAL_RESTRICTION_OUTCOME_MISMATCH: "Restrictions only apply to classes reported fit with restrictions.",
  MEDICAL_RESTRICTION_CLASS_NOT_COVERED: "A restriction is for a class this result doesn't cover.",
  MEDICAL_RESTRICTION_INSTRUCTIONS_REQUIRED: "Describe the restriction for \"Other\".",
  MEDICAL_APPOINTMENT_TIME_REQUIRED: "Enter the appointment time. To drop the appointment, cancel it.",
  APPLICATION_VEHICLE_CLASS_NOT_FOUND: "A class isn't on this application any more. It has been reloaded.",
  VEHICLE_CLASS_NOT_ACTIVE: "A class was withdrawn from this application. It has been reloaded.",
  MEDICAL_ASSESSMENT_NOT_FOUND: "This medical record no longer exists. The list has been reloaded.",
  MEDICAL_ASSESSMENT_NOT_EDITABLE: "This appointment can't be changed any more. It has been reloaded.",
  MEDICAL_ASSESSMENT_NOT_SCHEDULED: "This appointment isn't scheduled any more. It has been reloaded.",
  MEDICAL_RESULT_ALREADY_FINAL: "A result was already recorded for this appointment. Correct it instead.",
  MEDICAL_ASSESSMENT_NOT_CANCELLABLE: "This record can't be cancelled any more. It has been reloaded.",
  MEDICAL_RESULT_NOT_RECORDED: "This record has no result to correct. It has been reloaded.",
  MEDICAL_RESULT_ALREADY_CORRECTED: "This result was already corrected. Correct the newer record instead.",
  MEDICAL_DOCUMENT_NOT_CONFIGURED:
    "This application type has no medical certificate on its checklist, so it can't be ticked or scanned.",
  INVALID_APPLICATION_TRANSITION:
    "This application has changed status. It has been reloaded.",
  DMT_APPLICATION_DATE_IN_FUTURE: "The DMT date can't be in the future.",
  INVALID_DMT_BARCODE: "The DMT barcode must be 6–20 digits.",
  DMT_BARCODE_REQUIRES_DATE: "A DMT barcode needs the lodged date. Clear the barcode before clearing the date.",
  DMT_BARCODE_ALREADY_USED: "This DMT barcode is already recorded on another application in this school.",
  REASON_REQUIRED: "Give a reason.",
  APPLICANT_PHOTO_NOT_SET: "This application has no applicant photo.",
  BRANCH_HAS_OPEN_APPLICATIONS:
    "Cancel or abandon this branch's open licence applications first.",
  BRANCH_HAS_VEHICLES: "Transfer or retire this branch's vehicles first.",
  // Licence application finances (9C)
  APPLICATION_PACKAGE_PRICE_REQUIRED: "Agree the package price first.",
  APPLICATION_PACKAGE_PRICE_ALREADY_AGREED:
    "A price has already been agreed for this application. It has been reloaded.",
  PACKAGE_NOTES_REQUIRED_FOR_ZERO_PRICE: "Say why the package is free.",
  INVALID_PAYMENT_AMOUNT: "Enter a payment amount more than 0, with up to 2 decimals.",
  PAYMENT_EXCEEDS_OUTSTANDING: "The payment is more than the amount still due.",
  PAYMENT_DATE_IN_FUTURE: "The payment date can't be in the future.",
  REQUEST_ID_REUSED: "This form was already used for something else. Please save again.",
  APPLICATION_PRICE_REVISION_CONFLICT:
    "Payments or classes changed since you opened this. Check the updated figures and save again.",
  PRICE_UNCHANGED: "That's the current price. Choose \"Price stays the same\" instead.",
  PRICE_BELOW_WAIVED_AMOUNT: "The price can't go below the amount already waived.",
  CLASS_AMENDMENT_PRICE_REQUIRED: "Confirm the price: keep it or enter the new total.",
  INVALID_CLASS_AMENDMENT:
    "Nothing to change, or the same class is both added and withdrawn.",
  VEHICLE_CLASS_ALREADY_ON_APPLICATION: "A class you added is already on the application.",
  VEHICLE_CLASS_NOT_ON_APPLICATION: "A class you withdrew isn't on the application.",
  VEHICLE_CLASS_READD_NOT_SUPPORTED:
    "A withdrawn class can't be added back once the application is active.",
  APPLICATION_CLASS_AMENDMENT_NOT_ALLOWED: "One of these classes can't be changed any more.",
  APPLICATION_LAST_CLASS_WITHDRAWAL:
    "At least one class must remain. Cancel the application instead.",
  REFUND_EXCEEDS_CREDIT: "The refund is more than the customer is owed.",
  LEDGER_ENTRY_ALREADY_REVERSED: "This entry has already been reversed.",
  LEDGER_ENTRY_NOT_REVERSIBLE: "A reversal can't be reversed.",
  LEDGER_ENTRY_NOT_FOUND: "That entry wasn't found. The history has been reloaded.",
  REVERSAL_WOULD_MAKE_COLLECTED_NEGATIVE:
    "Reversing this would leave less than nothing collected. Reverse the refund first.",
  STAGE_NOT_CONDITIONAL: "This stage is fixed by the requirements and can't be changed.",
  STAGE_FOLLOWS_WRITTEN_TEST: "Written test training follows the written test. Confirm the written test instead.",
  APPLICATION_STAGE_NOT_FOUND: "That stage wasn't found. The stages have been reloaded.",
  STAGE_CLASS_WITHDRAWN: "This class was withdrawn, so its stages can't change.",
  ELIGIBILITY_REVIEW_STALE:
    "Some results changed since you opened this. They're highlighted — review them again.",
  ELIGIBILITY_RULE_NOT_FOUND:
    "A guideline no longer applies to this application. The review has been reloaded.",
  DUPLICATE_ACKNOWLEDGEMENT: "A guideline was listed twice. Try again.",
  APPLICATION_SNAPSHOT_PHOTO_REQUIRED:
    "The applicant details have no photo. Add one to the customer, then refresh from customer.",
  APPLICATION_ACKNOWLEDGEMENT_REQUIRED: "Some guidelines still need review before activation.",
  DOCUMENT_REMOVED: "This document was removed from the checklist. It has been reloaded.",
  APPLICATION_DOCUMENT_NOT_FOUND: "That document wasn't found. The checklist has been reloaded.",
  DOCUMENT_NOT_REMOVABLE: "Documents from the requirements can't be removed.",
  APPLICATION_FINANCIAL_CLOSURE_STALE:
    "The balance changed. Check it and confirm again.",
  APPLICATION_FINANCIAL_DISPOSITION_REQUIRED:
    "Choose what happens to the balance.",
  APPLICATION_FINANCIAL_CLOSURE_REASON_REQUIRED: "Give a reason for the balance decision.",
  APPLICATION_FINANCIAL_DISPOSITION_NOT_APPLICABLE:
    "Nothing is due either way any more. Confirm again.",
  VEHICLE_CLASS_NOT_PERMITTED:
    "The branch grade changed. Review the classes again.",
  // Written test (official DMT exam, Chunk 12)
  WRITTEN_TEST_NOT_FOUND: "That exam appointment wasn't found. The page has been reloaded.",
  APPLICATION_NOT_ACTIVE_FOR_EXAM: "Exams are scheduled for active applications only. Activate it or take it off hold first.",
  WRITTEN_TEST_NOT_APPLICABLE: "The written test isn't needed for this application.",
  WRITTEN_TEST_REQUIREMENT_UNRESOLVED: "Confirm with the DMT whether the written test is required first (Stages).",
  UNRESOLVED_WRITTEN_TEST_EXISTS: "Record what happened at the current appointment first.",
  WRITTEN_TEST_ALREADY_PASSED: "The written test is already passed.",
  EXAM_READINESS_ACKNOWLEDGEMENT_REQUIRED: "Review and tick the warnings before scheduling.",
  EXAM_READINESS_CHANGED: "Something changed since you reviewed it. Check the warnings again.",
  EXAM_APPOINTMENT_IN_PAST: "That date or time has passed. Past exams are recorded with “Record a past exam”.",
  EXAM_EVENT_IN_FUTURE: "The exam date can't be in the future.",
  EXAM_DATE_BEFORE_APPOINTMENT: "The exam date can't be before the appointment date. Fix the appointment first.",
  EXAM_NOT_YET_HELD: "The appointment hasn't happened yet, so it can't be marked absent.",
  ACTUAL_EXAM_DATE_REQUIRED: "Confirm the date they sat the exam.",
  WRITTEN_TEST_SCORE_INVALID: "The score must be between 0 and the maximum.",
  WRITTEN_TEST_OPTION_REQUIRES_FAILURE: "A re-examination fee or more training only goes with a failed exam.",
  WRITTEN_TEST_RESULT_ALREADY_RECORDED:
    "The result is already recorded. Add the fee with “Add re-examination fee”, or arrange classes in Written Test Training.",
  WRITTEN_TEST_FEE_ALREADY_RECORDED: "A re-examination fee is already recorded for this exam.",
  WRITTEN_TEST_NOT_FAILED: "A re-examination fee only follows a failed exam.",
  INVALID_FEE_AMOUNT: "That fee amount isn't allowed (it's too large or not a valid amount).",
  INVALID_WRITTEN_TEST_TRANSITION: "This appointment can't do that any more. The page has been reloaded.",
  EXAM_RESULT_REQUIRES_REVIEW: "Another appointment is still open. Record or cancel it before recording this pass.",
  CONCURRENT_MODIFICATION: "Someone else changed this just now. The page has been reloaded; check and try again.",
  WRITTEN_TEST_HAS_RECORDS: "The written test has a pass or an open appointment, so it can't be marked not needed.",
  // Learner permits (Chunk 13). Date-range and continuity codes keep the backend's specific message.
  LEARNER_PERMIT_RECONCILIATION_REQUIRED:
    "No written test pass is recorded before this permit was issued. Give a reason to record it anyway.",
  LEARNER_PERMIT_NOT_APPLICABLE: "A learner permit isn't needed for this application.",
  LEARNER_PERMIT_REQUIREMENT_UNRESOLVED:
    "Confirm with the DMT whether a learner permit is needed (in Stages) before recording one.",
  LEARNER_PERMIT_INITIAL_ALREADY_RECORDED:
    "A permit is already recorded. Record another permit document, or replace the existing one.",
  LEARNER_PERMIT_DUPLICATE_CURRENT_ENTITLEMENT:
    "A selected class is already covered by a permit. Replace that permit instead.",
  LEARNER_PERMIT_CLASS_WITHDRAWN: "A selected class was withdrawn from the application. The classes have been reloaded.",
  LEARNER_PERMIT_CLASS_COMPLETED: "A selected class is already completed. The classes have been reloaded.",
  LEARNER_PERMIT_CLASS_NOT_IN_APPLICATION: "A selected class isn't on this application. The classes have been reloaded.",
  LEARNER_PERMIT_CLASSES_REQUIRED: "Choose at least one class.",
  LEARNER_PERMIT_DUPLICATE_CLASS: "Each class can be listed once.",
  LEARNER_PERMIT_CONTINUITY_REQUIRED:
    "Say for each class whether the DMT recognises the earlier learner period, starts a new one, or hasn't confirmed it.",
  LEARNER_PERMIT_ISSUE_DATE_IN_FUTURE: "The issue date can't be in the future.",
  LEARNER_PERMIT_NOT_IN_FORCE: "This permit was replaced, voided or officially changed. The page has been reloaded.",
  LEARNER_PERMIT_ENTITLEMENT_NOT_IN_FORCE:
    "This class's permit was replaced or officially changed. The page has been reloaded.",
  LEARNER_PERMIT_CONTINUITY_ALREADY_CONFIRMED: "The learner period was already confirmed. The page has been reloaded.",
  LEARNER_PERMIT_RECONFIRMATION_NOT_REQUIRED: "This class doesn't need reconfirming any more. The page has been reloaded.",
  LEARNER_PERMIT_FEE_NOT_APPLICABLE: "A permit fee only applies to replacements, extensions and reissues.",
  LEARNER_PERMIT_FEE_ALREADY_RECORDED: "A fee is already recorded for this permit.",
  LEARNER_PERMIT_ALREADY_RECORDED:
    "This permit was already recorded without a fee. Add the fee with “Add fee” on the permit.",
  LEARNER_PERMIT_NOT_FOUND: "This permit no longer exists. The page has been reloaded.",
  LEARNER_PERMIT_ENTITLEMENT_NOT_FOUND: "This class's permit record no longer exists. The page has been reloaded.",
  LEARNER_PERMIT_FILE_NOT_FOUND: "No copy is attached to this permit.",
  LEARNER_PERMIT_HAS_RECORDS: "Permits are recorded for this application. Void or correct them first.",
  // Training warnings (theory and practical): shown in the warnings dialog.
  TRAINING_ACKNOWLEDGEMENT_REQUIRED: "Review the warnings to continue.",
  TRAINING_WARNINGS_CHANGED: "The warnings changed. Review them again.",
  INSTRUCTOR_DRIVING_IN_PROGRESS: "The trainer is in the middle of a driving turn. End it first.",
  INSTRUCTOR_TEACHING_THEORY: "You're running a written test training session. Complete it first.",
  // Practical (driving) training
  PRACTICAL_SESSION_NOT_FOUND: "This session no longer exists, or isn't yours to open.",
  PRACTICAL_PARTICIPANT_NOT_FOUND: "This booking no longer exists. The page has been reloaded.",
  DRIVING_TURN_NOT_FOUND: "This driving turn no longer exists. The page has been reloaded.",
  SESSION_REVISION_CONFLICT: "The session was changed by someone else. It has been reloaded: check it and try again.",
  SESSION_CLASS_LOCKED: "The class can't change once anyone is booked.",
  SESSION_START_PASSED: "This session has already started.",
  SESSION_NOT_BOOKABLE: "This session isn't taking bookings.",
  SESSION_CLASS_MISMATCH: "This session is for another class.",
  SESSION_NOT_IN_PROGRESS: "This session isn't running. It has been reloaded.",
  SESSION_NOT_STARTED: "This session hasn't started yet.",
  VEHICLE_REQUIRED: "Assign a vehicle first.",
  VEHICLE_RESERVED_FOR_TRAINING:
    "The vehicle is needed for a planned practical training session then. Choose another vehicle or time.",
  VEHICLE_IN_TRAINING: "The vehicle is in a running training session. Try again once it ends.",
  INSTRUCTOR_NOT_IN_BRANCH: "That instructor doesn't work in this branch.",
  INSTRUCTOR_NOT_QUALIFIED: "That instructor isn't qualified for this class.",
  INSTRUCTOR_NOT_ASSIGNABLE: "That instructor can't take sessions right now.",
  ASSIGNED_INSTRUCTOR_ONLY: "Only the session's instructor can do this.",
  ASSIGNMENT_ALREADY_ANSWERED: "This offer was already answered. The page has been reloaded.",
  ASSIGNMENT_NOT_ACCEPTED: "Accept the session first.",
  // Official practical test (Chunk 15)
  PRACTICAL_TEST_NOT_FOUND: "This practical test wasn't found. It may belong to another branch.",
  PRACTICAL_TEST_CLASS_NOT_FOUND: "That class isn't on this application.",
  APPLICATION_NOT_ACTIVE: "The application isn't active (it's a draft, on hold or closed). Reload to see its status.",
  APPLICATION_CLOSED: "The application is closed.",
  PRACTICAL_TEST_ACKNOWLEDGEMENT_REQUIRED: "Review the warnings to continue.",
  PRACTICAL_TEST_WARNINGS_CHANGED: "The warnings changed. Review them again.",
  PRACTICAL_TEST_SCHEDULING_BLOCKED: "Some classes can't be scheduled. See the readiness check.",
  PRACTICAL_TEST_NOT_APPLICABLE: "The practical test doesn't apply to this class.",
  PRACTICAL_TEST_REQUIREMENT_UNRESOLVED: "Confirm with the DMT whether the practical test applies (Stages) first.",
  PRACTICAL_TEST_ALREADY_PASSED: "This class already passed its practical test.",
  PRACTICAL_TEST_REVIEW_REQUIRED: "A pass for this class is under review. Resolve it first.",
  PRACTICAL_TEST_UNRESOLVED_ATTEMPT_EXISTS: "This class already has an open appointment. Reschedule it instead.",
  PRACTICAL_TEST_DATE_IN_PAST: "The appointment date can't be before today.",
  PRACTICAL_TEST_NOT_YET_DUE: "This can only be recorded on or after the appointment date.",
  PRACTICAL_TEST_DATE_IN_FUTURE: "The test date can't be in the future.",
  PRACTICAL_TEST_DATE_BEFORE_APPOINTMENT: "The test date can't be before the appointment date.",
  ACTUAL_TEST_DATE_REQUIRED: "Enter the date the test took place.",
  INVALID_PRACTICAL_TEST_TRANSITION: "That isn't possible in the test's current state. The page has been reloaded.",
  PRACTICAL_TEST_APPLICANT_PRESENT: "The applicant is checked in, so they can't be marked absent.",
  PRACTICAL_TEST_CHECK_IN_MIXED: "Check in one applicant at a time.",
  PRACTICAL_TEST_ATTEMPT_NOT_CONDUCTED: "Confirm that the DMT examined this class.",
  PRACTICAL_TEST_VEHICLE_CONFIRMATION_REQUIRED: "Confirm the vehicle used for the test.",
  VEHICLE_CLASS_MISMATCH: "That vehicle isn't for this class.",
  VEHICLE_NOT_IN_BRANCH: "That vehicle isn't at this branch on the test date.",
  PRACTICAL_TEST_RESULT_ALREADY_RECORDED: "A different result is already recorded. Use Correct to change it.",
  PRACTICAL_TEST_STALE_REVISION: "This test changed meanwhile. The page has been reloaded: check and try again.",
  PRACTICAL_TEST_REEXAM_FEE_ALREADY_RECORDED: "A re-examination fee is already recorded for this attempt.",
  PRACTICAL_TEST_FEE_REQUIRES_FAILURE: "A re-examination fee can only follow a failed test.",
  PRACTICAL_TEST_NOT_FAILED: "A re-examination fee can only follow a failed test.",
  PRACTICAL_TEST_NO_OPEN_REVIEW: "There's no open review on this test. The page has been reloaded.",
  PRACTICAL_TEST_REVIEW_NOT_APPLICABLE: "Only a recorded pass can be reviewed.",
  PRACTICAL_TEST_HAS_RECORDS: "This class has a practical test pass or an open appointment. Cancel or correct it first.",
  CLASS_COMPLETED: "This class is completed (its practical test passed), so it can't be withdrawn.",
  // Licence issuance and completion (Chunk 16)
  OFFICIAL_ENDORSEMENT_NOT_CONFIRMED: "Record the DMT endorsement first (and confirm the DMT endorsed the learner permit).",
  INCOMPLETE_REQUIRED_PRACTICAL_TESTS: "Not every required practical test is passed yet.",
  ISSUANCE_CLASS_COVERAGE_MISMATCH:
    "The endorsement must cover exactly the classes the application still requests. Reload; to change the classes, void the record and record it again.",
  LICENCE_ISSUANCE_CLASS_NOT_IN_APPLICATION: "A class isn't on this application any more. Reload the form.",
  LICENCE_ISSUANCE_SOURCE_INVALID: "A linked practical test or learner permit changed. Reload the form.",
  LICENCE_ISSUANCE_DATE_IN_FUTURE: "The issue date can't be in the future.",
  LICENCE_ISSUANCE_BEFORE_PRACTICAL_TEST: "The endorsement can't be dated before the practical test pass.",
  LICENCE_ISSUANCE_EXPIRY_INVALID: "The stated expiry must be after the issue date.",
  LICENCE_ISSUANCE_ENDORSEMENT_DATE_INVALID: "A class's endorsement date must be between its practical test pass and the issue date.",
  LICENCE_ISSUANCE_NOT_APPLICABLE: "Licence issuance doesn't apply to this application.",
  APPLICATION_ALREADY_FINALIZED: "The application is already closed. Reload to see it.",
  ISSUANCE_ALREADY_CONFIRMED_REVIEW_REQUIRED:
    "An endorsement is already recorded with different details. Use Correct to change it.",
  LICENCE_ISSUANCE_RECORDED:
    "The DMT endorsement is recorded, so this can't be changed. A manager can correct or void the endorsement first.",
  LICENCE_ISSUANCE_CHANGED: "The endorsement shown is no longer the current one. Reload and try again.",
  LICENCE_ISSUANCE_STALE_REVISION: "Someone changed this endorsement meanwhile. Reload and apply your change again.",
  LICENCE_ISSUANCE_VOIDED: "That endorsement record was voided. Record it again.",
  APPLICATION_OPERATIONAL_ACTIVITY_UNRESOLVED:
    "A written or practical test appointment is still open. Record its outcome or cancel it first.",
  APPLICATION_OUTSTANDING_BALANCE: "Money is still owed on this application. Record the payment, or waive it.",
  APPLICATION_REFUNDABLE_CREDIT_UNRESOLVED: "The customer is owed a refund. Record the refund first.",
  APPLICATION_FINANCIAL_UNINITIALIZED_OR_INCONSISTENT: "No agreed price is recorded. Agree the price first.",
  LICENCE_ISSUANCE_NOT_FOUND: "This endorsement record wasn't found.",
  LICENCE_ISSUANCE_FILE_NOT_FOUND: "There's no copy attached to this endorsement.",
  APPLICANT_DRIVING_IN_PROGRESS: "This applicant is driving right now. End the driving turn first.",
  VEHICLE_DRIVING_IN_PROGRESS: "This vehicle is being driven right now. End that turn first.",
  DRIVING_TURN_IN_PROGRESS: "Someone is still driving. End the driving turn first.",
  DRIVING_NOT_AUTHORIZED: "This applicant can't drive today. See the conditions.",
  EXISTING_LICENCE_CONFIRMATION_REQUIRED: "Say how you checked the applicant's existing licence.",
  NO_DRIVING_REASON_REQUIRED: "Some applicants came but didn't drive. Give a reason for each.",
  ODOMETER_REQUIRED: "Enter the odometer reading, or say why there isn't one.",
  OUTCOME_PENDING: "They drove again after the last assessment. Assess them first.",
  OUTCOME_NOT_RECORDED: "There's no assessment to correct.",
  PARTICIPANT_HAS_DRIVEN: "They drove in this session, so their attendance can't change.",
  PARTICIPANT_HAS_NOT_DRIVEN: "They haven't finished a driving turn yet.",
  PARTICIPANT_NOT_PENDING: "Their attendance is already recorded.",
  PARTICIPANT_NOT_ATTENDANCE_RECORDED: "Their attendance isn't recorded yet.",
  BOOKING_OF_EARLIER_CYCLE: "This booking was made before the class was reopened.",
  PRACTICAL_TRAINING_NOT_APPLICABLE: "Practical training isn't needed for this class.",
  PRACTICAL_TRAINING_ALREADY_COMPLETED: "Practical training for this class is complete. Reopen it first.",
  PRACTICAL_TRAINING_NOT_COMPLETED: "Practical training for this class isn't complete, so there's nothing to reopen.",
  APPLICATION_CLASS_NOT_ACTIVE: "This class was withdrawn or completed.",
  OPERATION_TIMED_OUT: "That took too long and nothing was saved. Try again.",
};

/**
 * User-facing message for an error from the BFF/backend.
 * Known codes map to fixed copy; `BAD_REQUEST` and unknown codes fall back to
 * the backend message.
 */
export const getApiErrorMessage = (
  error: unknown,
  fallback = "Something went wrong. Try again.",
): string | null => {
  if (!error) return null;
  if (error instanceof ApiError) {
    if (error.code && MESSAGES[error.code]) return MESSAGES[error.code];
    if (error.status === 429) return MESSAGES.TOO_MANY_REQUESTS;
    return error.message || fallback;
  }
  return fallback;
};

/** Copy for a bare code (e.g. per-item errors inside `details`). */
export const messageForCode = (code: string | undefined, fallback: string): string =>
  (code && MESSAGES[code]) || fallback;

/** The backend error code, when `error` is an `ApiError` that carries one. */
export const getApiErrorCode = (error: unknown): string | undefined =>
  error instanceof ApiError ? error.code : undefined;

/**
 * Codes handled app-wide by the QueryProvider (toast/refetch/redirect).
 * Feature UIs should not show a second message for these.
 */
const GLOBALLY_HANDLED_CODES = new Set([
  "SESSION_EXPIRED",
  "PASSWORD_CHANGE_REQUIRED",
  "TENANT_PERMISSION_DENIED",
  "BRANCH_ACCESS_DENIED",
  "TENANT_SUSPENDED",
]);

export const isGloballyHandledError = (error: unknown): boolean => {
  const code = getApiErrorCode(error);
  return code !== undefined && GLOBALLY_HANDLED_CODES.has(code);
};
