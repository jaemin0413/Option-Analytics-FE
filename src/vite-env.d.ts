/// <reference types="vite/client" />

interface ImportMetaEnv {
  // 개발 서버에서 백엔드 대신 고정 응답 상태(src/fixtures/index.ts)를 쓴다. 예: normal
  readonly VITE_FIXTURE?: string
}
