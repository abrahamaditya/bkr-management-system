import { readFileSync } from 'node:fs'
import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { Opening } from '../components/Notice'

const page = new DOMParser().parseFromString(readFileSync('index.html', 'utf8'), 'text/html')
const shape = (html: string) => html.replace(/src="[^"]*\/([^"/]+)"/, 'src="$1"').replace(/>\s+</g, '><').trim()

it('layar pembuka sama persis sebelum dan sesudah aplikasinya termuat', () => {
  render(<Opening />)
  expect(shape(screen.getByRole('main').outerHTML)).toBe(shape(page.querySelector('#root main')!.outerHTML))
})

it('layar pembuka punya gayanya sendiri, dengan warna latar yang sama dengan aplikasinya', () => {
  const own = page.querySelector('head style')!.textContent
  const app = readFileSync('src/index.css', 'utf8')
  const backs = [...own.matchAll(/--open-back: (#\w+)/g)].map((match) => match[1])
  expect(backs.toSorted()).toEqual([...app.matchAll(/--stage: (#\w+)/g)].map((match) => match[1]).toSorted())
})
