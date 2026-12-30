export type Point = { x: number; y: number; pressure: number }
export type Stroke = { id: string; color: string; width: number; points: Point[] }
export type BoardStyle = 'dots' | 'grid' | 'lines' | 'blank' | 'paper'
export type BoardImage = { id: string; src: string; x: number; y: number; width: number; height: number }
export type Page = { id: string; strokes: Stroke[]; graphs?: BoardImage[]; background?: BoardImage; style?: BoardStyle; title?: string }
export type Tool = 'pen' | 'eraser' | 'select' | 'pan' | 'cut'
export type BoardHandle = { resetView: () => void; exportPng: () => void; insertPosition: (size: { width: number; height: number }) => { x: number; y: number; width: number; height: number; visible: boolean }; insertPositions: (sizes: Array<{ width: number; height: number }>, anchor?: Stroke[]) => Array<{ x: number; y: number; width: number; height: number; visible: boolean }> }
