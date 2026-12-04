import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'EduChimera — One lesson. Limitless learning.',
  description:
    'AI-assisted learning platform for Nigerian secondary schools. Teachers publish lessons; AI generates source-grounded assessments; students study, take quizzes and see concept-level gaps.',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-navy-900 text-slate-100 antialiased">
        {children}
      </body>
    </html>
  )
}
