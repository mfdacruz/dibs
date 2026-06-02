export const metadata = {
  title: "Dibs — exactly-once allocation, globally",
  description: "Anti-oversell inventory engine on Aurora DSQL + Vercel.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}>
        {children}
      </body>
    </html>
  );
}
