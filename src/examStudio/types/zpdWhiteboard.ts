export type WhiteboardTool = 'pen' | 'highlighter' | 'line' | 'rect' | 'circle' | 'arrow' | 'eraser';

export interface WhiteboardPoint {
  x: number;
  y: number;
  pressure?: number;
}

export interface WhiteboardStroke {
  id: string;
  tool: WhiteboardTool;
  color: string;
  width: number;
  dashed?: boolean;
  points: WhiteboardPoint[];
  authorRole: 'teacher' | 'student';
  authorName: string;
  createdAt: number;
}

export interface WhiteboardNote {
  id: string;
  x: number;
  y: number;
  text: string;
  isFormula?: boolean;
  color: string;
  fontSize?: number;
  authorRole: 'teacher' | 'student';
  authorName: string;
  createdAt: number;
}

export interface SessionMindmapNode {
  id: string;
  stage: 'start' | 'bottleneck' | 'breakthrough' | 'practice';
  title: string;
  detail: string;
  formula?: string;
}
