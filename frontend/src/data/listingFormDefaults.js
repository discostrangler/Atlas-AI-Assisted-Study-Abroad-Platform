/**
 * Default empty shape for the recruiter listing editor.
 *
 * The editor now loads existing listings from the backend (Supabase) via
 * `GET /api/programs/<id>`; there is no localStorage or mock fallback. For a
 * brand-new listing (`/programs/new`) the page starts from this blank object
 * and the recruiter fills it in before saving.
 */
export function emptyListingForm() {
  return {
    programTitle: "",
    degreeLevel: "",
    entryTerm: "",
    listingStatus: "draft",
    country: "",
    city: "",
    major: "",
    tuition: "",
    livingCost: "",
    deadline: "",
    programDescription: "",
    researchTags: "",
    websiteUrl: "",
    priorDegree: "",
    acceptableMajors: "",
    minGpa: "",
    greGeneral: "",
    greSubject: "",
    toeflMin: "",
    ieltsMin: "",
    englishExemption: "",
    deadlinesText: "",
    documentsSectionText: "",
    questionsSectionText: "",
    rubricResearch: 30,
    rubricSop: 20,
    rubricAcademic: 20,
    rubricLor: 15,
    rubricTests: 15,
    feeAmount: "",
    feeWaiver: "",
    funding: "",
    stipend: "",
    visibilityLabel: "",
    contactEmail: "",
    dgsName: "",
    coordinatorNote: "",
    keyDatesText: "",
    complianceIntro: "",
  };
}
