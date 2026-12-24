/**
 * Typed API client used by both web and mobile.
 * Web: same-origin, session cookie (credentials: 'include').
 * Mobile: bearer token supplied by `getToken`.
 * Every route here is listed in docs/ARCHITECTURE.md (Route map).
 */
import type {
  Delivery,
  Enrollment,
  Industry,
  Journey,
  Match,
  MarketplaceStats,
  Me,
  Offer,
  OfferComment,
  Outcome,
  PortfolioItem,
  ReportSummary,
  SeekerNeed,
  SeekerTriageRow,
  ServiceDetail,
  ServiceSummary,
  Taxonomy,
} from './types';
import type {
  DeliveryInput,
  MilestoneInput,
  OfferInput,
  Onboarding,
  OutcomeInput,
  PortfolioItemInput,
  ProfileInput,
  RecommendInput,
  SeekerNeedInput,
  ServiceInput,
} from './schemas';
import type { FlowId } from './flows';
import type { AppMeta } from './modules';
import type { TeamGrant, TeamMember, TeamRevoke } from './team';
import type { Person } from './people';
import type { ContactInput, Mentor } from './site';
import type {
  AutoJoinInput,
  ChapterContactInput,
  ChapterDetail,
  ChapterMemberUpdateInput,
  ChapterProposalInput,
  ChapterSummary,
  JoinChapterInput,
  ServiceChapterTagsInput,
  ServiceChapters,
  Principles,
} from './modules/chapters';
import type { ChapterBoardRow, MyRecognition, PeopleBoard } from './modules/recognition';
import type {
  AcceptInviteInput,
  SuggestedReferrer,
  InvitePreview,
  ReferralRequest,
  ReferralRequestInput,
  Workplace,
  WorkplaceInput,
} from './modules/referrals';
import type { ChapterPlaybook, PlaybookInput } from './modules/playbook';
import type { DigestSettings } from './modules/digest';
import type { HelpAnswer, HelpIndex, ShowcaseItem, ShowcaseKind } from './modules/help';
import type {
  ChapterDashboard,
  ForumSuspension,
  ModerationAction,
  SuspendInput,
  NewPostInput,
  NewReplyInput,
  PostDetail,
  PostKind,
  PostPage,
  ReportInput,
  ReportedItem,
  TriageInput,
} from './modules/forum';

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

export interface ApiClientOptions {
  /** '' for same-origin (web); full origin for mobile, e.g. https://bridge.example.workers.dev */
  baseUrl: string;
  getToken?: () => Promise<string | null> | string | null;
}

export interface ServiceFilters {
  industry?: string;
  type?: string;
  skill?: string;
  track?: string;
  mode?: string;
  q?: string;
  /** CH10: a chapter slug (only when the chapters module is on). */
  chapter?: string;
  /** U7/S18: offerings (Services page) or listings (Careers and Opportunities). */
  family?: 'offering' | 'listing';
}

export function createApiClient(opts: ApiClientOptions) {
  async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const token = opts.getToken ? await opts.getToken() : null;
    if (token) headers.Authorization = `Bearer ${token}`;
    // `credentials` is a browser option (web cookie session); typed loosely so the
    // Worker's fetch types (which lack it) also accept this shared file.
    const init = {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'include',
    } as RequestInit;
    const res = await fetch(`${opts.baseUrl}/api${path}`, init);
    const text = await res.text();
    const data = text ? JSON.parse(text) : null;
    if (!res.ok) {
      throw new ApiError(res.status, data?.error?.code ?? 'error', data?.error?.message ?? res.statusText);
    }
    return data as T;
  }

  const qs = (params: Record<string, string | undefined>) => {
    const entries = Object.entries(params).filter(([, v]) => v !== undefined && v !== '');
    return entries.length ? `?${new URLSearchParams(entries as [string, string][])}` : '';
  };

  return {
    // Auth (P1, S1)
    requestOtp: (email: string) =>
      request<{ ok: true; devCode?: string; deliveredTo?: string; demo?: boolean }>('POST', '/auth/otp/request', { email }),
    verifyOtp: (email: string, code: string, client: 'web' | 'mobile') =>
      request<{ me: Me; token?: string }>('POST', '/auth/otp/verify', { email, code, client }),
    logout: () => request<{ ok: true }>('POST', '/auth/logout'),
    // T6 (temporary) demo login for sample accounts
    authConfig: () => request<{ demoLogin: boolean; seedDomains: string[] }>('GET', '/auth/config'),
    demoLogin: (email: string, client: 'web' | 'mobile') =>
      request<{ me: Me; token?: string }>('POST', '/auth/demo-login', { email, client }),

    // Platform (PL2): version, branch, commit and enabled modules
    meta: () => request<AppMeta>('GET', '/meta'),

    // Me
    me: () => request<{ me: Me | null }>('GET', '/me'),
    onboard: (input: Onboarding) => request<{ me: Me }>('PUT', '/me/onboarding', input),
    updateProfile: (input: ProfileInput) => request<{ me: Me }>('PUT', '/me/profile', input),
    saveNeed: (input: SeekerNeedInput) => request<{ need: SeekerNeed }>('POST', '/me/needs', input),
    journey: () => request<Journey>('GET', '/me/journey'),
    recommendations: () => request<{ matches: Match[] }>('GET', '/me/recommendations'),
    reportOutcome: (input: OutcomeInput) => request<{ outcome: Outcome }>('POST', '/me/outcomes', input),
    // Recipient portfolio (S16)
    portfolio: () => request<{ items: PortfolioItem[] }>('GET', '/me/portfolio'),
    addPortfolioItem: (input: PortfolioItemInput) => request<{ item: PortfolioItem }>('POST', '/me/portfolio', input),
    removePortfolioItem: (id: string) => request<{ ok: true }>('DELETE', `/me/portfolio/${id}`),

    // Training batches and projects (A19, FL5): mine as recipient or delivering donor
    myDeliveries: () => request<{ deliveries: Delivery[] }>('GET', '/deliveries/mine'),
    toggleMilestone: (deliveryId: string, milestoneId: string) =>
      request<{ delivery: Delivery }>('POST', `/deliveries/${deliveryId}/milestones/${milestoneId}/toggle`),

    // Catalogue (S5, C2)
    stats: () => request<MarketplaceStats>('GET', '/stats'),
    industries: () => request<{ industries: Industry[] }>('GET', '/industries'),
    taxonomy: (industryId: string) => request<Taxonomy>('GET', `/industries/${industryId}/taxonomy`),
    services: (f: ServiceFilters = {}) =>
      request<{ services: ServiceSummary[] }>('GET', `/services${qs({ ...f })}`),
    service: (id: string) => request<{ service: ServiceDetail }>('GET', `/services/${id}`),
    enroll: (serviceId: string) =>
      request<{ enrollment: Enrollment }>('POST', `/services/${serviceId}/enroll`),

    // Provider (P3, P4, P5, P8)
    myServices: () => request<{ services: ServiceSummary[] }>('GET', '/me/services'),
    myOffers: () => request<{ offers: Offer[] }>('GET', '/offers/mine'),
    createOffer: (input: OfferInput) => request<{ offer: Offer }>('POST', '/offers', input),
    offerComments: (offerId: string) =>
      request<{ comments: OfferComment[] }>('GET', `/offers/${offerId}/comments`),
    addOfferComment: (offerId: string, body: string) =>
      request<{ comment: OfferComment }>('POST', `/offers/${offerId}/comments`, { body }),

    // Any flow transition (FL1-FL8), authorised by flows.ts
    transition: (flow: FlowId, id: string, to: string, note?: string) =>
      request<{ id: string; status: string }>('POST', `/flows/${flow}/${id}/transition`, { to, note }),

    // Facilitator console (A1, A3, A7, A9, A11, A14, A17, A19)
    adminOffers: (status?: string) => request<{ offers: Offer[] }>('GET', `/admin/offers${qs({ status })}`),
    adminServices: (status?: string) =>
      request<{ services: ServiceSummary[] }>('GET', `/admin/services${qs({ status })}`),
    adminCreateService: (input: ServiceInput) =>
      request<{ service: ServiceDetail }>('POST', '/admin/services', input),
    adminSeekers: () => request<{ seekers: SeekerTriageRow[] }>('GET', '/admin/seekers'),
    adminSeekerMatches: (seekerId: string) =>
      request<{ need: SeekerNeed | null; needs: Journey['needs']; matches: Match[] }>('GET', `/admin/seekers/${seekerId}/matches`),
    adminRecommend: (input: RecommendInput) =>
      request<{ enrollment: Enrollment }>('POST', '/admin/recommendations', input),
    adminEnrollments: (status?: string, opts: { serviceId?: string; unassigned?: boolean } = {}) =>
      request<{ enrollments: Enrollment[] }>(
        'GET',
        `/admin/enrollments${qs({ status, service: opts.serviceId, unassigned: opts.unassigned ? '1' : undefined })}`,
      ),
    // P16 (ADR-036): providers of a service (and its facilitators) form batches from the queue.
    batchQueue: () => request<{ enrollments: Enrollment[] }>('GET', '/deliveries/queue'),
    createDelivery: (input: DeliveryInput) => request<{ delivery: Delivery }>('POST', '/deliveries', input),
    addDeliveryMembers: (deliveryId: string, enrollmentIds: string[]) =>
      request<{ delivery: Delivery }>('POST', `/deliveries/${deliveryId}/members`, { enrollmentIds }),
    adminDeliveries: (kind?: string) => request<{ deliveries: Delivery[] }>('GET', `/admin/deliveries${qs({ kind })}`),
    adminCreateDelivery: (input: DeliveryInput) => request<{ delivery: Delivery }>('POST', '/admin/deliveries', input),
    adminAddDeliveryMembers: (deliveryId: string, enrollmentIds: string[]) =>
      request<{ delivery: Delivery }>('POST', `/admin/deliveries/${deliveryId}/members`, { enrollmentIds }),
    adminAddMilestone: (deliveryId: string, input: MilestoneInput) =>
      request<{ delivery: Delivery }>('POST', `/admin/deliveries/${deliveryId}/milestones`, input),
    adminOutcomes: (status?: string) =>
      request<{ outcomes: Outcome[] }>('GET', `/admin/outcomes${qs({ status })}`),
    adminReport: () => request<ReportSummary>('GET', '/admin/reports/summary'),
    // Public site (U9, S19).
    contact: (input: ContactInput) => request<{ ok: true; emailed: boolean }>('POST', '/contact', input),
    mentors: (industry?: string) => request<{ mentors: Mentor[] }>('GET', `/mentors${qs({ industry })}`),
    // A21 people directory (facilitators: their industries; super admins: everyone).
    adminPeople: () => request<{ people: Person[] }>('GET', '/admin/people'),
    // A20 platform team (super admins only).
    adminTeam: () => request<{ team: TeamMember[] }>('GET', '/admin/team'),
    adminTeamGrant: (input: TeamGrant) => request<{ team: TeamMember[] }>('POST', '/admin/team', input),
    adminTeamRevoke: (input: TeamRevoke) => request<{ team: TeamMember[] }>('POST', '/admin/team/revoke', input),

    // Chapters module (v3: CH1-CH5, CH10, FL6). Only when /meta lists 'chapters'.
    chapters: (industry?: string) =>
      request<{ chapters: ChapterSummary[] }>('GET', `/chapters${qs({ industry })}`),
    myChapters: () => request<{ chapters: ChapterSummary[] }>('GET', '/chapters/mine'),
    chapter: (slug: string) => request<{ chapter: ChapterDetail }>('GET', `/chapters/${slug}`),
    principles: () => request<{ principles: Principles }>('GET', '/chapters/principles'),
    acceptPrinciples: (version: number) =>
      request<{ principles: Principles }>('POST', '/chapters/principles/accept', { version }),
    joinChapter: (slug: string, input: JoinChapterInput = {}) =>
      request<{ chapter: ChapterDetail }>('POST', `/chapters/${slug}/join`, input),
    leaveChapter: (slug: string) => request<{ chapter: ChapterDetail }>('POST', `/chapters/${slug}/leave`),
    autoJoinChapters: (input: AutoJoinInput) =>
      request<{ chapters: ChapterSummary[] }>('POST', '/chapters/auto-join', input),
    proposeChapter: (input: ChapterProposalInput) =>
      request<{ chapter: ChapterDetail }>('POST', '/chapters/proposals', input),
    reviewChapters: (status = 'proposed') =>
      request<{ chapters: ChapterDetail[] }>('GET', `/chapters/review${qs({ status })}`),
    updateChapterMember: (slug: string, userId: string, input: ChapterMemberUpdateInput) =>
      request<{ chapter: ChapterDetail }>('PUT', `/chapters/${slug}/members/${userId}`, input),
    updateChapterContact: (slug: string, input: ChapterContactInput) =>
      request<{ chapter: ChapterDetail }>('PUT', `/chapters/${slug}/contact`, input),
    // CH10: chapters a service is listed in; facilitators of its industry may change them.
    serviceChapters: (serviceId: string) => request<{ tags: ServiceChapters }>('GET', `/chapters/service-tags/${serviceId}`),
    setServiceChapters: (serviceId: string, input: ServiceChapterTagsInput) =>
      request<{ tags: ServiceChapters }>('PUT', `/chapters/service-tags/${serviceId}`, input),
    // Chapter forum (CH6, CH7, CH9, CH13; ADR-022). Members and facilitators only.
    chapterPosts: (slug: string, opts: { kind?: PostKind; cursor?: string | null } = {}) =>
      request<PostPage>('GET', `/chapters/${slug}/posts${qs({ kind: opts.kind, cursor: opts.cursor ?? undefined })}`),
    createPost: (slug: string, input: NewPostInput) =>
      request<{ post: PostDetail }>('POST', `/chapters/${slug}/posts`, input),
    chapterReports: (slug: string) => request<{ reports: ReportedItem[] }>('GET', `/chapters/${slug}/reports`),
    // Help assistant (HL1-HL5; ADR-030). Open to everyone, signed in or not.
    helpIndex: () => request<HelpIndex>('GET', '/help/index'),
    helpShowcase: (kind: ShowcaseKind) => request<{ items: ShowcaseItem[] }>('GET', `/help/showcase/${kind}`),
    helpAsk: (question: string) => request<HelpAnswer>('POST', '/help/ask', { question }),
    // CH11 weekly lead digest (ADR-029).
    digestSettings: () => request<{ settings: DigestSettings }>('GET', '/chapters/digest'),
    setDigest: (enabled: boolean) => request<{ settings: DigestSettings }>('PUT', '/chapters/digest', { enabled }),
    sendTestDigest: () => request<{ sent: boolean; deliveredTo: string | null }>('POST', '/chapters/digest/test'),
    // CH12 job-search playbook (ADR-027): public to read; lead, co-lead or facilitator to edit.
    playbook: (slug: string) => request<{ playbook: ChapterPlaybook }>('GET', `/chapters/${slug}/playbook`),
    savePlaybook: (slug: string, input: PlaybookInput) => request<{ playbook: ChapterPlaybook }>('PUT', `/chapters/${slug}/playbook`, input),
    // CH13 forum suspensions (facilitators; ADR-026).
    chapterSuspensions: (slug: string) => request<{ suspensions: ForumSuspension[] }>('GET', `/chapters/${slug}/suspensions`),
    suspendMember: (slug: string, input: SuspendInput) => request<{ suspension: ForumSuspension }>('POST', `/chapters/${slug}/suspensions`, input),
    liftSuspension: (id: string) => request<{ ok: true }>('POST', `/chapters/suspensions/${id}/lift`),
    post: (id: string) => request<{ post: PostDetail }>('GET', `/posts/${id}`),
    replyToPost: (id: string, input: NewReplyInput) =>
      request<{ post: PostDetail }>('POST', `/posts/${id}/replies`, input),
    reportContent: (postId: string, input: ReportInput, replyId?: string) =>
      request<{ post: PostDetail }>('POST', `/posts/${postId}${replyId ? `/replies/${replyId}` : ''}/report`, input),
    moderateContent: (postId: string, action: ModerationAction, replyId?: string) =>
      request<{ post: PostDetail }>('POST', `/posts/${postId}${replyId ? `/replies/${replyId}` : ''}/moderate`, { action }),
    // Help requests (CH8, FL8; other FL8 moves use transition('help', id, to)) and the lead dashboard (CH11).
    triageHelp: (postId: string, input: TriageInput) => request<{ post: PostDetail }>('POST', `/posts/${postId}/triage`, input),
    chapterDashboard: (slug: string) => request<{ dashboard: ChapterDashboard }>('GET', `/chapters/${slug}/dashboard`),

    // Referrals module (RF1-RF5, FL7; ADR-024). Only when /meta lists 'referrals'. Moves: transition('referral', id, to).
    workplace: () => request<{ workplace: Workplace | null }>('GET', '/referrals/workplace'),
    saveWorkplace: (input: WorkplaceInput) => request<{ workplace: Workplace | null }>('PUT', '/referrals/workplace', input),
    companies: (q: string) => request<{ companies: { id: string; name: string }[] }>('GET', `/referrals/companies${qs({ q })}`),
    requestReferral: (input: ReferralRequestInput) => request<{ referral: ReferralRequest }>('POST', '/referrals', input),
    myReferrals: () => request<{ referrals: ReferralRequest[] }>('GET', '/referrals/mine'),
    referralInbox: () => request<{ referrals: ReferralRequest[] }>('GET', '/referrals/inbox'),
    referralConnector: () => request<{ referrals: ReferralRequest[] }>('GET', '/referrals/connector'),
    referral: (id: string) => request<{ referral: ReferralRequest }>('GET', `/referrals/${id}`),
    referralForPost: (postId: string) => request<{ referral: ReferralRequest | null; canVolunteer: boolean; requestId: string | null }>('GET', `/referrals/by-post/${postId}`),
    declineReferral: (id: string) => request<{ referral: ReferralRequest }>('POST', `/referrals/${id}/decline`),
    volunteerReferral: (id: string) => request<{ referral: ReferralRequest }>('POST', `/referrals/${id}/volunteer`),
    createReferralInvite: (id: string) => request<{ token: string; expiresAt: string }>('POST', `/referrals/${id}/invites`),
    referralInvite: (token: string) => request<{ invite: InvitePreview }>('GET', `/referrals/invites/${token}`),
    acceptReferralInvite: (token: string, input: AcceptInviteInput = {}) =>
      request<{ referral: ReferralRequest }>('POST', `/referrals/invites/${token}/accept`, input),
    // RF6 (ADR-028): for the request's chapter leads only.
    referralSuggestions: (id: string) => request<{ suggestions: SuggestedReferrer[] }>('GET', `/referrals/${id}/suggestions`),
    askReferrer: (id: string, userId: string) => request<{ referral: ReferralRequest }>('POST', `/referrals/${id}/ask`, { userId }),

    // Forum: mark a reply helpful (CH6; RC1 points when recognition is on).
    markHelpful: (postId: string, replyId: string) => request<{ post: PostDetail }>('POST', `/posts/${postId}/replies/${replyId}/helpful`),
    // Recognition module (RC1-RC3; ADR-025). Only when /meta lists 'recognition'.
    myRecognition: () => request<{ recognition: MyRecognition }>('GET', '/recognition/me'),
    peopleBoard: (slug: string, month?: string) => request<{ board: PeopleBoard }>('GET', `/recognition/chapters/${slug}${qs({ month })}`),
    chapterBoard: (month?: string) => request<{ month: string; chapters: ChapterBoardRow[] }>('GET', `/recognition/chapters${qs({ month })}`),
    dismissPayItForward: (outcomeId: string) => request<{ ok: true }>('POST', '/recognition/pay-it-forward/dismiss', { outcomeId }),
    becomeDonor: () => request<{ ok: true }>('POST', '/recognition/pay-it-forward/donor'),
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
