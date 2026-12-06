// P4 check (fleet_plan.md): validator unit checks, and proof that the service
// layer keeps fleets apart — signed in as FLT-301, every FLT-302 record answers
// NOT_FOUND, lists never contain it, and the account-state gate holds.
//   pnpm check:services
// The sample services run in demo mode (real sign-in needs a Next server).
process.env.NEXT_PUBLIC_AUTH_SOURCE = "demo";
import "./lib/ts-loader.mjs";

const v = await import("../src/lib/validators.ts");
const { useDemoSettings } = await import("../src/stores/demo-settings.ts");
const shared = await import("../src/services/_shared.ts");
const docs = await import("../src/services/documents.ts");
const { db } = await import("../src/mock/db.ts");
const { iban, nif, plate } = await import("../src/mock/pt.ts");

useDemoSettings.setState({ latency: false, simulateErrors: false });

let passed = 0;
const failures = [];
const check = (ok, name) => (ok ? passed++ : failures.push(name));
async function rejects(promise, code, name) {
  try {
    await promise;
    failures.push(`${name}: resolved, expected ${code}`);
  } catch (e) {
    check(e?.code === code, `${name}: got ${e?.code ?? e}, expected ${code}`);
  }
}

// ── Validators ──────────────────────────────────────────────────────────
for (const [value, ok] of [
  ["123456789", true],
  ["245 678 911", false],
  ["123456780", false],
  ["501234560", false],
  ["12345678", false],
  ["abcdefghi", false],
])
  check(v.isValidNif(value) === ok, `isValidNif(${value}) should be ${ok}`);
check(
  v.isValidNipc("500100144") && !v.isValidNipc("123456789") && !v.isValidNipc("500100145"),
  "isValidNipc",
);
for (const [value, ok] of [
  ["PT50000201231234567890154", true],
  ["PT50 0002 0123 1234 5678 9015 4", true],
  ["PT50000201231234567890155", false],
  ["ES9121000418450200051332", false],
  ["PT5000020123", false],
])
  check(v.isValidPtIban(value) === ok, `isValidPtIban(${value}) should be ${ok}`);
for (const [value, ok] of [
  ["AA-12-BB", true],
  ["12-AB-34", true],
  ["12-34-AB", true],
  ["AB-12-34", true],
  ["ab12cd", true],
  ["AAA-12-B", false],
  ["12-12-12", false],
])
  check(v.isValidPlate(value) === ok, `isValidPlate(${value}) should be ${ok}`);
check(v.formatPlate("aa12bb") === "AA-12-BB", "formatPlate");
check(
  v.isValidPostalCode("1000-123") &&
    !v.isValidPostalCode("1000123") &&
    !v.isValidPostalCode("100-1234"),
  "isValidPostalCode",
);
for (const [value, ok] of [
  ["+351912345678", true],
  ["+351 932 345 678", true],
  ["912345678", true],
  ["00351962345678", true],
  ["+351212345678", false],
  ["+35191234567", false],
])
  check(v.isValidPtMobile(value) === ok, `isValidPtMobile(${value}) should be ${ok}`);
check(v.normalizeMobile("912 345 678") === "+351912345678", "normalizeMobile");
check(
  v.validateUpload({ name: "a.pdf", size: 1000, mimeType: "application/pdf" }) === null,
  "upload pdf ok",
);
check(
  v.validateUpload({ name: "a.png", size: 11 * 1024 * 1024, mimeType: "image/png" }) === "fileSize",
  "upload > 10 MB",
);
check(
  v.validateUpload({ name: "a.docx", size: 10, mimeType: "application/msword" }) === "fileType",
  "upload .docx",
);
check(
  v.validateUpload({ name: "a.jpg", size: 0, mimeType: "image/jpeg" }) === "fileEmpty",
  "upload empty",
);
// The sample data's generators produce values the validators accept.
for (let i = 0; i < 200; i++) {
  check(v.isValidNif(nif()), "generated NIF valid");
  check(v.isValidNipc(nif("5")), "generated NIPC valid");
  check(v.isValidPtIban(iban()), "generated IBAN valid");
  check(v.isValidPlate(plate(2015 + (i % 10))), "generated plate valid");
}
const zr = (schema, value) => schema.safeParse(value);
check(
  zr(v.zIban(), "PT50000201231234567890154").success && !zr(v.zIban(), "PT50").success,
  "zIban",
);
check(zr(v.zNif(), "").error?.issues[0]?.message === "required", "zNif empty → required");
check(zr(v.zMobile(), "+351 212").error?.issues[0]?.message === "mobile", "zMobile → mobile");
check(
  shared.presentCustomer({ firstName: " Maria ", lastName: "silva" }).lastInitial === "S",
  "presentCustomer initial",
);
check(
  Object.keys(shared.presentCustomer({ firstName: "Ana", lastName: "Costa" })).join() ===
    "firstName,lastInitial",
  "presentCustomer keys",
);

// ── Fleet scope ─────────────────────────────────────────────────────────
const session = (fleetId) => {
  const f = db.fleets.require(fleetId);
  return {
    fleetId,
    name: f.manager.firstName,
    email: f.manager.email,
    company: f.business.legalName,
    accountStatus: f.accountStatus,
    signedInAt: new Date().toISOString(),
  };
};
const signIn = (fleetId) => shared.setSessionSource(() => (fleetId ? session(fleetId) : null));

signIn(null);
await rejects(docs.listDocuments({ page: 1, pageSize: 10 }), "UNAUTHORIZED", "no session → list");

signIn("FLT-301");
const otherDoc = db.documents
  .all()
  .find((d) => d.fleetId === "FLT-302" && d.ownerType === "DRIVER");
const otherDriver = db.drivers.all().find((d) => d.fleetId === "FLT-302");
const otherVehicle = db.vehicles.all().find((x) => x.fleetId === "FLT-302");
await rejects(docs.getDocument(otherDoc.id), "NOT_FOUND", "FLT-301 → FLT-302 document");
await rejects(
  docs.getRequirements("DRIVER", otherDriver.id),
  "NOT_FOUND",
  "FLT-301 → FLT-302 driver requirements",
);
await rejects(
  docs.getRequirements("VEHICLE", otherVehicle.id),
  "NOT_FOUND",
  "FLT-301 → FLT-302 vehicle requirements",
);
await rejects(
  docs.getRequirements("FLEET", "FLT-302"),
  "NOT_FOUND",
  "FLT-301 → FLT-302 fleet requirements",
);
await rejects(
  docs
    .listDocuments({ page: 1, pageSize: 10, ownerId: otherDriver.id })
    .then((p) => (p.total ? p : Promise.reject({ code: "EMPTY" }))),
  "EMPTY",
  "filter by FLT-302 owner returns nothing",
);
const file = { name: "seguro.pdf", size: 120_000, mimeType: "application/pdf" };
const nextYear = new Date(Date.now() + 365 * 86_400_000).toISOString();
await rejects(
  docs.uploadDocument({
    ownerType: "VEHICLE",
    ownerId: otherVehicle.id,
    type: "INSURANCE",
    file,
    expiresAt: nextYear,
  }),
  "NOT_FOUND",
  "upload to FLT-302 vehicle",
);
await rejects(docs.getDocument("DOC-00000"), "NOT_FOUND", "unknown document");

const all = await docs.listDocuments({ page: 1, pageSize: 500 });
check(
  all.total > 300 && all.items.every((d) => d.fleetId === "FLT-301"),
  `FLT-301 list only has its own documents (${all.total})`,
);
const search = await docs.listDocuments({ page: 1, pageSize: 500, q: otherDriver.lastName });
check(
  search.items.every((d) => d.fleetId === "FLT-301"),
  "search never leaks another fleet",
);
const counts = await docs.getDocumentCounts();
check(counts.all === all.total, "counts match the list");
const expiring = await docs.listDocuments({ page: 1, pageSize: 500, expiringWithinDays: 30 });
check(
  expiring.items.every(
    (d) => d.expiresAt && Date.parse(d.expiresAt) - Date.now() < 30 * 86_400_000,
  ),
  "expiring filter",
);
const own = await docs.getDocument(all.items[0].id);
check(own.id === all.items[0].id && own.ownerName, "own document readable with owner name");

// Mutations validate, replace, and write an activity entry.
const myVehicle = db.vehicles
  .all()
  .find((x) => x.fleetId === "FLT-301" && x.approval === "APPROVED");
await rejects(
  docs.uploadDocument({
    ownerType: "VEHICLE",
    ownerId: myVehicle.id,
    type: "DRIVING_LICENCE",
    file,
    expiresAt: nextYear,
  }),
  "VALIDATION",
  "wrong document type for owner",
);
await rejects(
  docs.uploadDocument({
    ownerType: "VEHICLE",
    ownerId: myVehicle.id,
    type: "INSURANCE",
    file: { ...file, name: "x.exe", mimeType: "application/x-msdownload" },
    expiresAt: nextYear,
  }),
  "VALIDATION",
  "bad file type",
);
await rejects(
  docs.uploadDocument({ ownerType: "VEHICLE", ownerId: myVehicle.id, type: "INSURANCE", file }),
  "VALIDATION",
  "missing expiry",
);
const activityBefore = db.activity.size;
const uploaded = await docs.uploadDocument({
  ownerType: "VEHICLE",
  ownerId: myVehicle.id,
  type: "INSURANCE",
  file,
  expiresAt: nextYear,
});
check(
  uploaded.status === "PENDING" && uploaded.fleetId === "FLT-301",
  "upload → PENDING in own fleet",
);
check(
  db.activity.size === activityBefore + 1 &&
    db.activity.all()[0].action === "DOCUMENT_REPLACED" &&
    db.activity.all()[0].fleetId === "FLT-301",
  "upload wrote a DOCUMENT_REPLACED activity entry",
);
const insurance = (
  await docs.listDocuments({ page: 1, pageSize: 50, ownerId: myVehicle.id, type: ["INSURANCE"] })
).items;
check(
  insurance.length === 1 && insurance[0].id === uploaded.id,
  "replaced document leaves the list",
);

// The other fleet sees its own data, and not FLT-301's new upload.
signIn("FLT-302");
await rejects(docs.getDocument(uploaded.id), "NOT_FOUND", "FLT-302 → FLT-301's new document");
const theirs = await docs.listDocuments({ page: 1, pageSize: 500 });
check(
  theirs.total > 0 && theirs.items.every((d) => d.fleetId === "FLT-302"),
  "FLT-302 list only has its own documents",
);

// Account-state gate (§E): panel services need APPROVED.
for (const [fleet, status] of [
  ["FLT-303", "PENDING"],
  ["FLT-304", "SUBMITTED"],
  ["FLT-305", "REJECTED"],
  ["FLT-306", "BLOCKED"],
]) {
  signIn(fleet);
  await rejects(
    docs.listDocuments({ page: 1, pageSize: 10 }),
    "FORBIDDEN",
    `${status} fleet → panel list`,
  );
}
signIn("FLT-305");
const req = await docs.getRequirements("FLEET", "FLT-305");
check(
  !req.eligible && req.requirements.some((r) => r.state === "REJECTED"),
  "REJECTED fleet sees its rejected company documents",
);
signIn("FLT-306");
await rejects(
  docs.getRequirements("FLEET", "FLT-306"),
  "FORBIDDEN",
  "BLOCKED fleet → requirements",
);

// ── Auth (P5) ───────────────────────────────────────────────────────────
const auth = await import("../src/services/auth.ts");
const gate = await import("../src/lib/account-gate.ts");
const emailOf = (id) => db.fleets.require(id).manager.email;
signIn(null);

// Route rules (§E).
for (const [status, path, ok] of [
  ["APPROVED", "/dashboard", true],
  ["APPROVED", "/drivers/DRV-1", true],
  ["APPROVED", "/onboarding", false],
  ["APPROVED", "/blocked", false],
  ["PENDING", "/onboarding", true],
  ["PENDING", "/onboarding/business", true],
  ["PENDING", "/onboarding/status", false],
  ["PENDING", "/dashboard", false],
  ["SUBMITTED", "/onboarding/status", true],
  ["SUBMITTED", "/onboarding/business", false],
  ["SUBMITTED", "/dashboard", false],
  ["REJECTED", "/onboarding/status", true],
  ["REJECTED", "/onboarding/documents", true],
  ["REJECTED", "/rides", false],
  ["BLOCKED", "/blocked", true],
  ["BLOCKED", "/dashboard", false],
  ["BLOCKED", "/onboarding", false],
])
  check(gate.canOpen(status, path) === ok, `canOpen(${status}, ${path}) should be ${ok}`);
check(
  gate.homeFor("APPROVED") === "/dashboard" &&
    gate.homeFor("PENDING") === "/onboarding" &&
    gate.homeFor("SUBMITTED") === "/onboarding/status" &&
    gate.homeFor("REJECTED") === "/onboarding/status" &&
    gate.homeFor("BLOCKED") === "/blocked",
  "homeFor",
);
check(
  gate.safeNextPath("//evil.com") === null &&
    gate.safeNextPath("https://evil.com") === null &&
    gate.safeNextPath("/\\evil.com") === null &&
    gate.safeNextPath("/rides?tab=live") === "/rides?tab=live",
  "safeNextPath",
);
check(gate.landingFor("APPROVED", "/rides?tab=live") === "/rides?tab=live", "next kept");
check(gate.landingFor("BLOCKED", "/rides") === "/blocked", "next outside the state → home");
check(gate.landingFor("APPROVED", "/login") === "/dashboard", "next = login → home");
check(gate.landingFor("SUBMITTED", "/about-us") === "/about-us", "public next kept");

// Sign in: every state may sign in and gets its own session.
for (const id of ["FLT-301", "FLT-303", "FLT-304", "FLT-305", "FLT-306"]) {
  const r = await auth.signIn({ email: emailOf(id).toUpperCase(), password: "x" });
  check(
    r.status === "SIGNED_IN" &&
      r.session.fleetId === id &&
      r.session.accountStatus === db.fleets.require(id).accountStatus,
    `sign in ${id}`,
  );
}
check(
  db.activity.all()[0].action === "SIGNED_IN" && db.activity.all()[0].fleetId === "FLT-306",
  "sign-in writes SIGNED_IN for the right fleet",
);
// Unknown e-mail and wrong password answer the same.
const unknown = await auth.signIn({ email: "nobody@example.pt", password: "x" }).catch((e) => e);
const wrong = await auth
  .signIn({ email: emailOf("FLT-303"), password: auth.DEMO_WRONG_PASSWORD })
  .catch((e) => e);
check(
  unknown.field === "credentials" && wrong.field === "credentials" && unknown.code === wrong.code,
  "unknown e-mail and wrong password look the same",
);
// 5 wrong passwords → locked, even with the right one; other e-mails unaffected.
const lockEmail = emailOf("FLT-304");
let last;
for (let i = 1; i <= 5; i++)
  last = await auth
    .signIn({ email: lockEmail, password: auth.DEMO_WRONG_PASSWORD })
    .catch((e) => e);
check(
  last.field === "locked" && last.details.until - Date.now() > 14 * 60_000,
  "5th wrong password locks for 15 minutes",
);
const whileLocked = await auth.signIn({ email: lockEmail, password: "right" }).catch((e) => e);
check(whileLocked.field === "locked", "right password refused while locked");
check(
  (await auth.signIn({ email: emailOf("FLT-301"), password: "x" })).status === "SIGNED_IN",
  "another e-mail is not locked",
);
// Forgot password: same answer shape for unknown e-mails; reset lifts the lock.
check(
  Object.keys(await auth.requestPasswordReset("nobody@example.pt")).length === 0,
  "forgot password: unknown e-mail → no link",
);
const { demoResetToken } = await auth.requestPasswordReset(lockEmail);
check(
  (await auth.checkResetToken(demoResetToken)).sentTo.includes("***"),
  "reset link masks the e-mail",
);
await rejects(auth.resetPassword(demoResetToken, "short"), "VALIDATION", "weak password");
await auth.resetPassword(demoResetToken, "Nova-Palavra-2026!");
await rejects(auth.checkResetToken(demoResetToken), "CONFLICT", "reset link single-use");
await rejects(auth.checkResetToken("not-a-token"), "NOT_FOUND", "bad reset link");
check(
  (await auth.signIn({ email: lockEmail, password: "x" })).status === "SIGNED_IN",
  "reset lifts the lock",
);
// Device limit: FLT-302 starts with 3 other devices.
const limited = await auth.signIn({ email: emailOf("FLT-302"), password: "x" });
check(
  limited.status === "DEVICE_LIMIT" &&
    limited.challenge.devices.length === auth.DEVICE_LIMIT &&
    limited.challenge.devices[0].signedInAt <= limited.challenge.devices[1].signedInAt,
  "device limit lists the devices, oldest first",
);
const oldest = limited.challenge.devices[0].id;
const s302 = await auth.continueWithDeviceLimit(limited.challenge.id, oldest);
check(s302.fleetId === "FLT-302", "sign out the oldest → signed in");
await rejects(
  auth.continueWithDeviceLimit(limited.challenge.id, oldest),
  "CONFLICT",
  "challenge single-use",
);
shared.setSessionSource(() => s302);
const devices = await auth.listDevices();
check(
  devices.length === auth.DEVICE_LIMIT &&
    !devices.some((d) => d.id === oldest) &&
    devices.filter((d) => d.current).length === 1,
  "oldest gone, this device added",
);
await auth.signOut("user");
check(
  (await auth.listDevices()).every((d) => !d.current) &&
    db.activity.all()[0].action === "SIGNED_OUT",
  "sign out drops this device and logs it",
);
signIn("FLT-306");
const blocked = await auth.getAccountState();
check(blocked.accountStatus === "BLOCKED" && blocked.block?.reason, "blocked page gets the reason");
signIn("FLT-305");
const rejected = await auth.getAccountState();
check(
  rejected.rejection?.reason && rejected.rejection.steps.length > 0,
  "status page gets the rejection",
);

// ── Onboarding (P6) ─────────────────────────────────────────────────────
const ob = await import("../src/services/onboarding.ts");
const { reset } = await import("../src/mock/db.ts");
signIn(null);
const newEmail = "nova.frota@exemplo.pt";
await rejects(
  ob.signUp({ email: emailOf("FLT-301"), password: "Forte-Senha-2026!", acceptTerms: true }),
  "CONFLICT",
  "sign-up: e-mail in use",
);
await rejects(
  ob.signUp({ email: newEmail, password: "fraca", acceptTerms: true }),
  "VALIDATION",
  "sign-up: weak password",
);
await rejects(
  ob.signUp({ email: newEmail, password: "Forte-Senha-2026!", acceptTerms: false }),
  "VALIDATION",
  "sign-up: terms",
);
const newSession = await ob.signUp({
  email: newEmail,
  password: "Forte-Senha-2026!",
  acceptTerms: true,
});
check(
  /^FLT-9\d\d$/.test(newSession.fleetId) && newSession.accountStatus === "PENDING",
  "sign-up → new PENDING fleet",
);
shared.setSessionSource(() => newSession);
let ov = await ob.getOnboarding();
check(ov.step === "VERIFY_EMAIL" && ov.completedSteps.join() === "ACCOUNT", "resume at step 2");
await rejects(ob.resendEmailCode(), "CONFLICT", "resend before 60 s");
await rejects(
  ob.savePersonal({ firstName: "Rui", lastName: "Sousa", phone: "912345678" }),
  "CONFLICT",
  "step 3 before the e-mail is verified",
);
for (let i = 1; i <= 4; i++)
  await rejects(ob.verifyEmail("000000"), "VALIDATION", `wrong code ${i}`);
const paused = await ob.verifyEmail("000000").catch((e) => e);
check(paused.field === "paused", "5th wrong code pauses");
await rejects(ob.verifyEmail(ob.DEMO_EMAIL_CODE), "CONFLICT", "right code refused while paused");
// Lift the pause by hand (scripts can't wait 15 minutes).
const codes = await import("../src/services/onboarding.ts");
codes.clearEmailCodes();
ov = await ob.verifyEmail(ob.DEMO_EMAIL_CODE);
check(ov.step === "PERSONAL", "e-mail verified → step 3");
await rejects(
  ob.savePersonal({ firstName: "Rui", lastName: "Sousa", phone: "+351 212 345 678" }),
  "VALIDATION",
  "landline refused",
);
ov = await ob.savePersonal({ firstName: "Rui", lastName: "Sousa", phone: "912 345 678" });
check(ov.personal.phone === "+351912345678" && ov.step === "BUSINESS", "personal saved");
const business = {
  legalName: "Sousa Mobilidade, Lda.",
  commercialName: "Sousa Mobilidade",
  licenceNumber: "1234-5678-9012",
  nif: "500100144",
  tvdeLicenceNumber: "TVDE-OP-2026-12345",
  tvdeLicenceExpiresAt: nextYear,
};
await rejects(ob.saveBusiness({ ...business, nif: "500100145" }), "VALIDATION", "bad NIPC");
await rejects(
  ob.saveBusiness({ ...business, licenceNumber: "12345" }),
  "VALIDATION",
  "bad licence",
);
await rejects(
  ob.saveBusiness({ ...business, tvdeLicenceExpiresAt: "2020-01-01" }),
  "VALIDATION",
  "expired TVDE licence",
);
ov = await ob.saveBusiness(business);
check(ov.step === "LOCATION", "business saved");
const location = {
  street: "Avenida da Liberdade 100",
  city: "Lisboa",
  district: "Lisboa",
  postalCode: "1250-146",
  pin: { lat: 38.7205, lng: -9.1456 },
};
await rejects(ob.saveLocation({ ...location, pin: undefined }), "VALIDATION", "pin required");
await rejects(ob.saveLocation({ ...location, postalCode: "1250146" }), "VALIDATION", "postal code");
await rejects(
  ob.saveLocation({ ...location, pin: { lat: 41.15, lng: -8.61 } }),
  "VALIDATION",
  "pin in Porto, address in Lisboa",
);
await rejects(
  ob.saveLocation({ ...location, pin: { lat: 40.4, lng: -3.7 } }),
  "VALIDATION",
  "pin in Madrid",
);
ov = await ob.saveLocation(location);
check(ov.step === "DOCUMENTS", "location saved");
await rejects(ob.completeDocuments(), "VALIDATION", "documents missing");
for (const { type, needsExpiry } of ob.ONBOARDING_DOCUMENTS)
  await docs.uploadDocument({
    ownerType: "FLEET",
    ownerId: newSession.fleetId,
    type,
    file,
    expiresAt: needsExpiry ? nextYear : undefined,
  });
ov = await ob.completeDocuments();
check(ov.step === "BANK" && ov.documents.every((d) => d.document), "documents complete");
await rejects(
  ob.saveBank({ holder: "Sousa", iban: "PT50000201231234567890155" }),
  "VALIDATION",
  "bad IBAN",
);
ov = await ob.saveBank({ holder: "Sousa Mobilidade, Lda.", iban: iban() });
check(ov.step === "AGREEMENT" && ov.bank.iban.startsWith("PT50"), "bank saved");
// "Reload": the generated data is rebuilt, onboarding progress survives.
reset();
ov = await ob.getOnboarding();
check(ov.step === "AGREEMENT" && ov.business.nif === "500100144", "progress survives a reload");
await rejects(
  ob.signAndSubmit({
    signatoryType: "SELF",
    signatoryRole: "Gerente",
    method: "DRAWN",
    accept: true,
  }),
  "VALIDATION",
  "signature required",
);
await rejects(
  ob.signAndSubmit({
    signatoryType: "AUTHORIZED_REPRESENTATIVE",
    signatoryRole: "Procurador",
    method: "DRAWN",
    drawing: "data:image/png;base64,AAAA",
    accept: true,
  }),
  "VALIDATION",
  "representative name required",
);
ov = await ob.signAndSubmit({
  signatoryType: "SELF",
  signatoryRole: "Gerente",
  method: "DRAWN",
  drawing: "data:image/png;base64,AAAA",
  accept: true,
});
check(
  ov.accountStatus === "SUBMITTED" && ov.agreement.status === "PARTY_SIGNED" && ov.submittedAt,
  "sign & submit → SUBMITTED",
);
check(ov.editableSteps.length === 0, "nothing editable while SUBMITTED");
await rejects(ob.saveBank({ holder: "x", iban: iban() }), "CONFLICT", "SUBMITTED can't edit");
// Reject → fix the named document → resubmit → approve.
ov = await ob.demoDecide("REJECT");
check(
  ov.accountStatus === "REJECTED" &&
    ov.rejection?.documentIds.length === 1 &&
    ov.editableSteps.join() === "DOCUMENTS",
  "reject names the certificate and reopens Documents",
);
await rejects(ob.resubmit(), "CONFLICT", "resubmit before the fix");
await rejects(
  ob.savePersonal({ firstName: "A", lastName: "B", phone: "912345678" }),
  "CONFLICT",
  "only the named steps reopen",
);
await docs.uploadDocument({
  ownerType: "FLEET",
  ownerId: newSession.fleetId,
  type: "COMPANY_CERTIFICATE",
  file,
  expiresAt: nextYear,
});
reset();
ov = await ob.resubmit();
check(ov.accountStatus === "SUBMITTED" && !ov.rejection, "replace + reload + resubmit → SUBMITTED");
ov = await ob.demoDecide("APPROVE");
check(ov.accountStatus === "APPROVED", "approve → APPROVED");
reset();
const approved = await docs.listDocuments({ page: 1, pageSize: 50 });
check(
  approved.total >= ob.ONBOARDING_DOCUMENTS.length &&
    approved.items.every((d) => d.fleetId === newSession.fleetId),
  "approved fleet opens the panel services with its own documents",
);
// Another fleet never sees the new fleet.
signIn("FLT-301");
await rejects(
  docs.getRequirements("FLEET", newSession.fleetId),
  "NOT_FOUND",
  "FLT-301 → new fleet",
);
// Sign-up again with the same e-mail is refused; sign in works.
signIn(null);
check(
  (await auth.signIn({ email: newEmail, password: "x" })).status === "SIGNED_IN",
  "the new account can sign in",
);

// ── Dashboard (P7) ──────────────────────────────────────────────────────
const dash = await import("../src/services/dashboard.ts");
const { resolveDateRange } = await import("../src/lib/date-range.ts");
const finishedIn = (fleetId, from, to) =>
  db.rides
    .all()
    .filter(
      (r) =>
        r.fleetId === fleetId &&
        ["COMPLETED", "CANCELLED", "EXPIRED"].includes(r.status) &&
        dash.rideTime(r) >= from &&
        dash.rideTime(r) <= to,
    );
for (const fleetId of ["FLT-301", "FLT-302"]) {
  signIn(fleetId);
  for (const preset of ["today", "7d", "30d"]) {
    const range = resolveDateRange(preset);
    const stats = await dash.getDashboardStats(range);
    const own = finishedIn(fleetId, stats.from, stats.to);
    check(stats.rides.total === own.length, `${fleetId} ${preset}: rides = own finished rides`);
    check(
      stats.rides.completed + stats.rides.cancelled === stats.rides.total,
      `${fleetId} ${preset}: completed + cancelled = total`,
    );
    check(
      stats.earnings.fleetCents ===
        own
          .filter((r) => r.status === "COMPLETED")
          .reduce((sum, r) => sum + r.fleetEarningCents, 0),
      `${fleetId} ${preset}: earnings = own completed rides`,
    );
    const trends = await dash.getTrends(range);
    check(
      trends.reduce((sum, p) => sum + p.completed + p.cancelled, 0) === stats.rides.total &&
        trends.reduce((sum, p) => sum + p.earningsCents, 0) === stats.earnings.fleetCents,
      `${fleetId} ${preset}: trend totals = cards`,
    );
    check(
      preset === "today"
        ? trends.length >= 23 && trends[0].bucket.includes("T")
        : !trends[0].bucket.includes("T"),
      `${fleetId} ${preset}: hourly only for one day`,
    );
    const elapsed = Math.min(Date.parse(stats.to), Date.now()) - Date.parse(stats.from) + 1;
    check(
      stats.rides.previousTotal ===
        finishedIn(
          fleetId,
          new Date(Date.parse(stats.from) - elapsed).toISOString(),
          new Date(Date.parse(stats.from) - 1).toISOString(),
        ).length,
      `${fleetId} ${preset}: previous = same elapsed time before`,
    );
    const top = await dash.getTopDrivers(range);
    check(
      [...top.bestRated, ...top.mostRides].every((d) => db.drivers.get(d.id)?.fleetId === fleetId),
      `${fleetId} ${preset}: top drivers are the fleet's own`,
    );
    check(
      top.bestRated.every((d) => d.reviews >= dash.MIN_REVIEWS_TO_RANK),
      `${fleetId} ${preset}: best rated need ${dash.MIN_REVIEWS_TO_RANK} reviews`,
    );
  }
  const stats = await dash.getDashboardStats(resolveDateRange("30d"));
  const { drivers, vehicles } = stats;
  check(
    drivers.free + drivers.onRide === drivers.online && drivers.online <= drivers.active,
    `${fleetId}: driver status adds up`,
  );
  check(
    vehicles.byCategory.ECONOMY + vehicles.byCategory.COMFORT + vehicles.byCategory.PREMIUM ===
      vehicles.total &&
      vehicles.total ===
        db.vehicles.all().filter((x) => x.fleetId === fleetId && x.approval === "APPROVED").length,
    `${fleetId}: composition = own approved vehicles`,
  );
  // Each attention count equals the total of the list it links to.
  const attention = await dash.getAttention();
  const count = (kind) => attention.find((a) => a.kind === kind)?.count ?? 0;
  check(
    count("DOCUMENTS_EXPIRING") ===
      (await docs.listDocuments({ page: 1, pageSize: 1, expiringWithinDays: dash.EXPIRING_DAYS }))
        .total,
    `${fleetId}: expiring count = /documents?expiring=30 total`,
  );
  check(
    count("DOCUMENTS_REJECTED") ===
      (await docs.listDocuments({ page: 1, pageSize: 1, status: ["REJECTED"] })).total,
    `${fleetId}: rejected count = /documents?status=REJECTED total`,
  );
  check(
    count("SOS_OPEN") ===
      db.sos.all().filter((a) => a.fleetId === fleetId && a.status === "OPEN").length,
    `${fleetId}: open SOS = own open alerts`,
  );
  check(
    attention.every((a) => a.count > 0 && a.href.startsWith("/")),
    `${fleetId}: attention leaves out zeros`,
  );
}
signIn("FLT-301");
const big = await dash.getDashboardStats(resolveDateRange("30d"));
check(big.rides.total > 0 && big.drivers.active > 0, "FLT-301 dashboard has data");
// The newly approved fleet (onboarding above) has nothing yet: all zeros, no errors.
signIn(newSession.fleetId);
const empty = await dash.getDashboardStats(resolveDateRange("30d"));
check(
  empty.rides.total === 0 &&
    empty.drivers.active === 0 &&
    empty.earnings.fleetCents === 0 &&
    empty.rating.average === null &&
    empty.vehicles.total === 0,
  "new fleet: dashboard is all zeros",
);
const emptyTop = await dash.getTopDrivers(resolveDateRange("30d"));
check(!emptyTop.bestRated.length && !emptyTop.mostRides.length, "new fleet: no top drivers");
check((await dash.getAttention()).length === 0, "new fleet: nothing needs attention");
// Not open before approval.
signIn("FLT-303");
await rejects(dash.getDashboardStats({}), "FORBIDDEN", "PENDING fleet → dashboard");

// ── Drivers (P8) ────────────────────────────────────────────────────────
const drv = await import("../src/services/drivers.ts");
const { meetsPasswordRules } = await import("../src/lib/password.ts");
const ALL = { page: 1, pageSize: 500 };
const ids = (page) =>
  page.items
    .map((d) => d.id)
    .sort()
    .join();
for (const fleetId of ["FLT-301", "FLT-302"]) {
  signIn(fleetId);
  const own = db.drivers.all().filter((d) => d.fleetId === fleetId);
  const all = await drv.listDrivers(ALL);
  check(all.total === own.length, `${fleetId} drivers: total = own drivers`);
  check(
    all.items.every((d) => d.fleetId === fleetId),
    `${fleetId} drivers: only own rows`,
  );
  // Masked in the list, full on the detail page.
  check(
    all.items.every((d) => d.email.includes("***") && d.phone.includes("***")),
    `${fleetId} drivers: e-mail and phone masked in the list`,
  );
  check(
    all.items.every((d) => !d.bank.iban || d.bank.iban.startsWith("*")),
    `${fleetId} drivers: IBAN masked in the list`,
  );
  const sample = own.find((d) => d.vehicleId) ?? own[0];
  const full = await drv.getDriver(sample.id);
  check(full.email === sample.email && full.phone === sample.phone, `${fleetId}: detail unmasked`);
  // Search: name, ID, e-mail, phone, plate.
  const plate = sample.vehicleId ? db.vehicles.get(sample.vehicleId).plate : undefined;
  for (const [what, q] of [
    ["name", `${sample.firstName} ${sample.lastName}`],
    ["ID", sample.id],
    ["e-mail", sample.email],
    ["phone", sample.phone.slice(-9)],
    ...(plate
      ? [
          ["plate", plate],
          ["plate without dashes", plate.replace(/-/g, "")],
        ]
      : []),
  ]) {
    const found = await drv.listDrivers({ ...ALL, q });
    check(
      found.items.some((d) => d.id === sample.id),
      `${fleetId}: search by ${what} finds the driver`,
    );
  }
  // Dashboard links land on lists with the same totals.
  const stats = await dash.getDashboardStats({});
  const active = await drv.listDrivers({ ...ALL, view: "active" });
  check(active.total === stats.drivers.active, `${fleetId}: ?status=active = dashboard active`);
  check(
    (await drv.listDrivers({ ...ALL, view: "active", online: true })).total ===
      stats.drivers.online,
    `${fleetId}: ?status=active&online=true = dashboard online`,
  );
  check(
    (await drv.listDrivers({ ...ALL, view: "active", online: false })).total ===
      stats.drivers.active - stats.drivers.online,
    `${fleetId}: ?status=active&online=false = dashboard offline`,
  );
  const review = (await dash.getAttention()).find(
    (a) => a.href === "/drivers?verification=UNDER_REVIEW",
  );
  check(
    (await drv.listDrivers({ ...ALL, verification: ["UNDER_REVIEW"] })).total ===
      (review?.count ?? 0),
    `${fleetId}: ?verification=UNDER_REVIEW = attention count`,
  );
  // Status pages split every driver into known groups; filters combine (AND).
  for (const view of drv.DRIVER_VIEW_KEYS) {
    const rows = (await drv.listDrivers({ ...ALL, view })).items;
    check(
      rows.every((d) => drv.DRIVER_VIEWS[view](d)),
      `${fleetId}: view ${view} rule holds`,
    );
  }
  const combined = await drv.listDrivers({
    ...ALL,
    view: "active",
    hasVehicle: false,
    online: false,
  });
  check(
    combined.total ===
      own.filter(
        (d) =>
          d.verification === "APPROVED" &&
          d.accountStatus === "ACTIVE" &&
          !d.vehicleId &&
          !d.online,
      ).length,
    `${fleetId}: filters combine`,
  );
  const expiring = await drv.listDrivers({ ...ALL, expiring: true });
  check(
    expiring.items.every((d) =>
      [d.licence.expiresAt, d.tvde.expiresAt, ...d.documents.map((x) => x.expiresAt)].some(
        (e) => e && Date.parse(e) - Date.now() < 30 * 86_400_000,
      ),
    ) &&
      (fleetId !== "FLT-301" || expiring.total > 0),
    `${fleetId}: expiring filter`,
  );
  // Export = the filtered rows, masked.
  const filters = { view: "active", online: true };
  const exported = await drv.exportDrivers(filters);
  const listed = await drv.listDrivers({ ...ALL, ...filters });
  check(
    exported
      .map((d) => d.id)
      .sort()
      .join() === ids(listed) && exported.every((d) => d.email.includes("***")),
    `${fleetId}: export = filtered rows, masked`,
  );
  // Sort.
  const byRating = (await drv.listDrivers({ ...ALL, sort: "rating:desc" })).items;
  check(
    byRating.every((d, i) => i === 0 || byRating[i - 1].rating >= d.rating),
    `${fleetId}: sort by rating`,
  );
  const byName = (await drv.listDrivers({ ...ALL, sort: "name:asc", pageSize: 5 })).items;
  check(byName.length === Math.min(5, own.length), `${fleetId}: page size`);
}
// Isolation: FLT-302's drivers never reach FLT-301.
signIn("FLT-301");
await rejects(drv.getDriver(otherDriver.id), "NOT_FOUND", "FLT-301 → FLT-302 driver");
for (const q of [
  otherDriver.id,
  otherDriver.email,
  `${otherDriver.firstName} ${otherDriver.lastName}`,
])
  check(
    !(await drv.listDrivers({ ...ALL, q })).items.some((d) => d.fleetId !== "FLT-301"),
    `FLT-301 search "${q}" finds no FLT-302 driver`,
  );
check(
  !(await drv.exportDrivers({})).some((d) => d.fleetId !== "FLT-301"),
  "FLT-301 export has no FLT-302 driver",
);
// Add driver: validation, conflicts, then the new login.
const good = {
  firstName: "Rita",
  lastName: "Claude Teste",
  email: "rita.p8@example.pt",
  phone: "912 000 801",
  sendEmail: true,
};
for (const [what, input, field] of [
  ["empty first name", { ...good, firstName: " " }, "firstName"],
  ["bad e-mail", { ...good, email: "rita@" }, "email"],
  ["bad mobile", { ...good, phone: "212345678" }, "phone"],
]) {
  try {
    await drv.createDriver(input);
    failures.push(`create driver with ${what}: resolved`);
  } catch (e) {
    check(
      e.code === "VALIDATION" && e.field === field,
      `create driver with ${what} → VALIDATION ${field}`,
    );
  }
}
for (const [what, email] of [
  ["own driver's e-mail", sample301().email],
  ["another fleet's driver e-mail", otherDriver.email.toUpperCase()],
]) {
  try {
    await drv.createDriver({ ...good, email });
    failures.push(`create driver with ${what}: resolved`);
  } catch (e) {
    check(e.code === "CONFLICT" && e.field === "email", `create driver with ${what} → CONFLICT`);
  }
}
function sample301() {
  return db.drivers.all().find((d) => d.fleetId === "FLT-301");
}
const before301 = (await drv.listDrivers(ALL)).total;
const created = await drv.createDriver(good);
check(/^DRV-2\d{4}$/.test(created.driver.id) && created.driver.id >= "DRV-21000", "new driver ID");
check(meetsPasswordRules(created.temporaryPassword), "temporary password meets the rules");
check(
  created.driver.verification === "NOT_SUBMITTED" &&
    created.driver.accountStatus === "ACTIVE" &&
    !created.driver.eligible &&
    !created.driver.online &&
    created.driver.licence.status === "MISSING" &&
    created.driver.phone === "+351912000801",
  "new driver starts NOT_SUBMITTED, not eligible, offline, mobile normalised",
);
check((await drv.listDrivers(ALL)).total === before301 + 1, "new driver in the list");
check(
  (await drv.listDrivers({ ...ALL, view: "pending", q: "rita.p8@example.pt" })).total === 1,
  "new driver on Pending verification, found by e-mail",
);
check(
  (await drv.listDrivers({ ...ALL, sort: "expiry:asc" })).items.at(-1).licence.expiresAt === "",
  "drivers without a licence sort last by expiry",
);
const createdEntry = db.activity
  .all()
  .find((a) => a.action === "DRIVER_CREATED" && a.targetId === created.driver.id);
check(
  createdEntry?.fleetId === "FLT-301" &&
    !JSON.stringify(createdEntry).includes(created.temporaryPassword),
  "DRIVER_CREATED activity entry, without the password",
);
try {
  await drv.createDriver({ ...good, email: "other.p8@example.pt" });
  failures.push("same mobile twice: resolved");
} catch (e) {
  check(e.code === "CONFLICT" && e.field === "phone", "same mobile twice → CONFLICT phone");
}
signIn("FLT-302");
await rejects(drv.getDriver(created.driver.id), "NOT_FOUND", "FLT-302 → FLT-301's new driver");
signIn("FLT-303");
await rejects(drv.listDrivers(ALL), "FORBIDDEN", "PENDING fleet → drivers");
await rejects(drv.createDriver(good), "FORBIDDEN", "PENDING fleet → add driver");

if (failures.length) {
  console.error(`✗ ${failures.length} failed, ${passed} passed:`);
  for (const f of failures) console.error("  - " + f);
  process.exit(1);
}
console.log(
  `✓ ${passed} checks passed (validators, fleet isolation, account-state gate, activity log, auth, onboarding, dashboard, drivers).`,
);
