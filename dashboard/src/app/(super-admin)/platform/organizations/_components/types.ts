export interface OrganizationOwnerSummary {
  id: string;
  name: string;
  email: string;
}

export interface OrganizationListItem {
  id: string;
  name: string;
  slug: string;
  city: string;
  country: string;
  currency: string;
  timezone: string;
  createdAt: string;
  updatedAt: string;
  owner: OrganizationOwnerSummary | null;
  memberCount: number;
}
