// Public pages the Play Store asks for. shortcut: wording not yet checked by a lawyer; do that before the store listing.
const Page = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <main className="mx-auto max-w-2xl space-y-4 overflow-y-auto px-4 py-8 text-body leading-relaxed text-foreground" style={{ height: "100dvh" }}>
    <h1 className="text-xl font-semibold">{title}</h1>
    {children}
    <p><a href="/" className="text-primary underline">Back to ClusterHR</a></p>
  </main>
);
const H = ({ children }: { children: React.ReactNode }) => <h2 className="pt-2 text-section font-semibold">{children}</h2>;

export function PrivacyPage() {
  return (
    <Page title="ClusterHR privacy policy">
      <p>ClusterHR is the staff system your employer uses for attendance, leave, pay and HR records. Your employer decides why your data is used.</p>
      <H>What is collected</H>
      <p>Your name, employee number, contact details, date of birth, job and pay details, identity and bank numbers you or HR enter, attendance and leave, documents and photos you upload, and messages you send inside the app.</p>
      <p>If you punch from your phone: your location at the moment of punching and while the punch screen is open, and a picture of your face. The saved face set-up is a set of numbers, not a photo. Location is never read while the app is closed.</p>
      <p>If you allow notifications: an address for your phone, so it can be told that something is waiting. The message itself is not sent to the notification service.</p>
      <H>Why</H>
      <p>To record attendance, pay you correctly, meet employment law, and run HR. There are no advertisements and your data is not sold.</p>
      <H>Who sees it</H>
      <p>You, the people in your company whose job needs it (HR, finance, your managers), and the service providers that host the system (Google Cloud and Firebase, and the database provider).</p>
      <H>How long and how safely</H>
      <p>Records are kept as long as employment and tax laws require. Traffic is encrypted, and sensitive numbers and face set-ups are encrypted where they are stored.</p>
      <H>Your choices</H>
      <p>You can ask your HR office to see, correct or delete your data, or raise a complaint with them. See <a href="/delete-data" className="text-primary underline">deleting your data</a>. You may also complain to the Data Protection Board of India.</p>
    </Page>
  );
}

export function DeleteDataPage() {
  return (
    <Page title="Deleting your data or account">
      <p>Your ClusterHR login is made by your employer. To close it or delete your data, write to your HR office with your name and employee number, or raise it from Issue Management inside the app.</p>
      <p>Your face set-up, location history and notification address can be removed on request.</p>
      <p>Attendance, salary, tax and provident fund records that the law requires your employer to keep are kept for that period and then removed.</p>
    </Page>
  );
}
