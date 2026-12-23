import type { OrderSide } from '../types/api'

// 주문 번호는 입력이 바뀔 때만 새로 만든다. 답을 못 받은 주문을 다시 보내도 서버가 한 번만 받는다
export type Draft = { side: OrderSide; text: string; id: string; retry: boolean }
export const newDraft = (side: OrderSide, text = ''): Draft => ({ side, text, id: crypto.randomUUID(), retry: false })
