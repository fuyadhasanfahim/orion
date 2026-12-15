import {
    Body,
    Button,
    Container,
    Head,
    Heading,
    Hr,
    Html,
    Link,
    Preview,
    Section,
    Text,
} from "@react-email/components";
import { render } from "@react-email/render";
import type { TenantRole } from "../generated/prisma/enums.js";
import type { InvitationType } from "../modules/invitations/invitation.types.js";

interface InvitationEmailProps {
    email: string;
    invitationUrl: string;
    expiresAt: Date;
    type: InvitationType;
    // Only meaningful (and only ever set) for TENANT_MEMBER.
    organizationName?: string;
    role?: TenantRole;
}

const TENANT_ROLE_LABEL: Record<TenantRole, string> = {
    OWNER: "Owner",
    ADMIN: "Admin",
    MANAGER: "Manager",
    RECEPTIONIST: "Receptionist",
    HOUSEKEEPER: "Housekeeper",
    ACCOUNTANT: "Accountant",
    MAINTENANCE: "Maintenance",
};

const COPY: Record<InvitationType, { preview: string; heading: string; body: string }> = {
    PLATFORM_OWNER: {
        preview: "You've been invited to join Orion as a hotel owner",
        heading: "You've been invited to Orion",
        body: "You have been invited to join Orion as a hotel owner. Accept the invitation below to create your account and set up your hotel.",
    },
    TENANT_MEMBER: {
        preview: "You're invited to join Orion",
        heading: "Orion",
        body: "You've been invited to join Orion. Accept it to create your account.",
    },
    LEGACY: {
        preview: "You're invited to join Orion",
        heading: "Orion",
        body: "You've been invited to join Orion. Accept it to create your account.",
    },
};

function InvitationEmail({
    email,
    invitationUrl,
    expiresAt,
    type,
    organizationName,
    role,
}: InvitationEmailProps) {
    const staffCopy =
        type === "TENANT_MEMBER" && organizationName && role
            ? {
                  preview: `You're invited to join ${organizationName} on Orion`,
                  heading: `Join ${organizationName} on Orion`,
                  body: `You've been invited to join ${organizationName} on Orion as ${TENANT_ROLE_LABEL[role]}. Accept the invitation below to create your account.`,
              }
            : null;
    const copy = staffCopy ?? COPY[type];
    const expiresLabel = expiresAt.toLocaleString("en-US", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "UTC",
    });

    return (
        <Html>
            <Head />
            <Preview>{copy.preview}</Preview>
            <Body
                style={{ backgroundColor: "#f4f4f5", fontFamily: "Helvetica, Arial, sans-serif" }}
            >
                <Container
                    style={{
                        backgroundColor: "#ffffff",
                        margin: "40px auto",
                        padding: "32px",
                        borderRadius: "12px",
                        maxWidth: "480px",
                    }}
                >
                    <Heading style={{ fontSize: "20px", color: "#18181b" }}>{copy.heading}</Heading>
                    <Text style={{ fontSize: "16px", color: "#18181b" }}>{copy.body}</Text>
                    <Text style={{ fontSize: "14px", color: "#52525b" }}>
                        This invitation was sent to <strong>{email}</strong>.
                    </Text>
                    <Section style={{ textAlign: "center", margin: "28px 0" }}>
                        <Button
                            href={invitationUrl}
                            style={{
                                backgroundColor: "#18181b",
                                color: "#ffffff",
                                padding: "12px 24px",
                                borderRadius: "8px",
                                fontSize: "14px",
                                textDecoration: "none",
                            }}
                        >
                            Accept Invitation
                        </Button>
                    </Section>
                    <Text style={{ fontSize: "12px", color: "#71717a" }}>
                        Or copy and paste this link into your browser:
                        <br />
                        <Link href={invitationUrl} style={{ color: "#3f3f46" }}>
                            {invitationUrl}
                        </Link>
                    </Text>
                    <Text style={{ fontSize: "12px", color: "#71717a" }}>
                        This invitation expires on {expiresLabel} UTC.
                    </Text>
                    <Hr style={{ borderColor: "#e4e4e7", margin: "24px 0" }} />
                    <Text style={{ fontSize: "12px", color: "#a1a1aa" }}>
                        If you weren&apos;t expecting this invitation, you can safely ignore this
                        email.
                    </Text>
                </Container>
            </Body>
        </Html>
    );
}

export function renderInvitationEmail(props: InvitationEmailProps): Promise<string> {
    return render(<InvitationEmail {...props} />);
}
