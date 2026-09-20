// Placeholder invitation lookup. This is NOT part of Better Auth — Better
// Auth has no generic invitation concept outside its organization plugin,
// which is out of scope until the Organization/Hotel backend task. There is
// no invitation database model yet, so this only validates that a token is
// present in the URL and returns the existing mock invitation data. Replace
// this with a real lookup once invitations are persisted.
import { MOCK_INVITATION, type MockInvitation } from "@/lib/mock-auth";

export async function getInvitationByToken(token: string | undefined): Promise<MockInvitation | null> {
  if (!token) return null;
  return MOCK_INVITATION;
}
