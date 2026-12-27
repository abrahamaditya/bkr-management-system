import type { ReactNode } from 'react'
import { text } from '../text/id'
import { KidTrio } from './Art'

export const Notice = ({ title, body, children }: { title: string; body: string; children?: ReactNode }) => (
  <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-6 text-center">
    <KidTrio className="w-56" />
    <h1 className="mt-5 text-3xl leading-tight">{title}</h1>
    <p className="mt-2 mb-6 text-lg text-muted">{body}</p>
    {children}
  </main>
)

export const Opening = () => (
  <main className="grid min-h-dvh place-items-center" aria-busy="true">
    <p role="status" className="font-display text-xl font-bold text-muted">
      {text.login.opening}
    </p>
  </main>
)
