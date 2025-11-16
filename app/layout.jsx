export const metadata = {
  title: 'Agentic Uploader',
  description: 'Upload and manage source data for AI workflows',
};

import './globals.css';

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
