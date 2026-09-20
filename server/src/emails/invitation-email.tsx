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

interface InvitationEmailProps {
    email: string;
    invitationUrl: string;
    expiresAt: Date;
}

function InvitationEmail({ email, invitationUrl, expiresAt }: InvitationEmailProps) {
    const expiresLabel = expiresAt.toLocaleString("en-US", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "UTC",
    });

    return (
        <Html>
            <Head />
            <Preview>You&apos;re invited to join Orion</Preview>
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
                    <Heading style={{ fontSize: "20px", color: "#18181b" }}>Orion</Heading>
                    <Text style={{ fontSize: "16px", color: "#18181b" }}>
                        You&apos;ve been invited to join Orion.
                    </Text>
                    <Text style={{ fontSize: "14px", color: "#52525b" }}>
                        This invitation was sent to <strong>{email}</strong>. Accept it to create
                        your account.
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
