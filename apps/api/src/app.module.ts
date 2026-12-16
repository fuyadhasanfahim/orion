import { Module } from "@nestjs/common";
import { HealthController } from "./health.controller.js";
import { BillingController } from "./modules/billing/billing.controller.js";
import { AccountingController } from "./modules/accounting/accounting.controller.js";
import { CompanyController } from "./modules/companies/company.controller.js";
import { EmployeeController } from "./modules/employees/employee.controller.js";
import { GuestController } from "./modules/guests/guest.controller.js";
import { HousekeepingController } from "./modules/housekeeping/housekeeping.controller.js";
import { InvitationController } from "./modules/invitations/invitation.controller.js";
import { LeaveController } from "./modules/leave/leave.controller.js";
import { NotificationController } from "./modules/notifications/notification.controller.js";
import { OnboardingController } from "./modules/onboarding/onboarding.controller.js";
import { PasswordResetOtpController } from "./modules/password-reset-otp/password-reset-otp.controller.js";
import { PayrollController } from "./modules/payroll/payroll.controller.js";
import { PermissionsController } from "./modules/permissions/permissions.controller.js";
import { PlatformController } from "./modules/platform/platform.controller.js";
import { PublicController } from "./modules/public/public.controller.js";
import { RatePlanController } from "./modules/rate-plans/rate-plan.controller.js";
import { ReportsController } from "./modules/reports/reports.controller.js";
import { ReservationController } from "./modules/reservations/reservation.controller.js";
import { RoomTypeController } from "./modules/room-types/room-type.controller.js";
import { RoomController } from "./modules/rooms/room.controller.js";
import { SettingsController } from "./modules/settings/settings.controller.js";
import { ShiftController } from "./modules/shifts/shift.controller.js";
import { StaffController } from "./modules/staff/staff.controller.js";
import { StatsController } from "./modules/stats/stats.controller.js";
import { SubscriptionController } from "./modules/subscription/subscription.controller.js";
import { TaskController } from "./modules/tasks/task.controller.js";
import { TenantController } from "./modules/tenant/tenant.controller.js";

@Module({
    controllers: [
        HealthController,
        BillingController,
        AccountingController,
        CompanyController,
        EmployeeController,
        GuestController,
        HousekeepingController,
        InvitationController,
        LeaveController,
        NotificationController,
        OnboardingController,
        PasswordResetOtpController,
        PayrollController,
        PermissionsController,
        PlatformController,
        PublicController,
        RatePlanController,
        ReportsController,
        ReservationController,
        RoomTypeController,
        RoomController,
        SettingsController,
        ShiftController,
        StaffController,
        StatsController,
        SubscriptionController,
        TaskController,
        TenantController,
    ],
})
export class AppModule {}
