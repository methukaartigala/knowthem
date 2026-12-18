import '@testing-library/jest-dom/vitest'
import 'fake-indexeddb/auto'
import { configure } from '@testing-library/react'

// The suite runs many jsdom files in parallel; the 1 s default is too tight for the longer lists on a busy machine.
configure({ asyncUtilTimeout: 6000 })
