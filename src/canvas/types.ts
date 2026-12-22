export type Point = { x: number; y: number; pressure: number }
export type Stroke = { id: string; color: string; width: number; points: Point[] }
export type Page = { id: string; strokes: Stroke[] }
export type Tool = 'pen' | 'eraser' | 'select' | 'pan'
export type BoardHandle = { resetView: () => void; exportPng: () => void }
