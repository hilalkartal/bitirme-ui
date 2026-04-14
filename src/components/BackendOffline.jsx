/**
 * Shown when the Spring Boot backend is unreachable (ECONNREFUSED / port 8080 down).
 */
export default function BackendOffline({ onRetry }) {
  return (
    <div className="flex flex-col items-center justify-center h-full gap-5 text-center px-8">
      {/* Pulse icon */}
      <div className="relative">
        <div className="w-16 h-16 rounded-full bg-amber-100 flex items-center justify-center">
          <svg className="w-8 h-8 text-amber-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
              d="M5 12h14M12 5l7 7-7 7" />
          </svg>
        </div>
        <span className="absolute -top-1 -right-1 w-4 h-4 bg-rose-400 rounded-full border-2 border-white animate-pulse" />
      </div>

      <div>
        <p className="text-base font-semibold text-slate-700">Backend not reachable</p>
        <p className="text-sm text-slate-500 mt-1 max-w-xs">
          The Spring Boot server on{' '}
          <code className="bg-slate-100 px-1 py-0.5 rounded text-xs font-mono">
            {import.meta.env.VITE_API_BASE_URL || 'http://localhost:8081'}
          </code>{' '}
          is not running.
        </p>
      </div>

      {/* Steps */}
      <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-left w-full max-w-sm">
        <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">How to start the backend</p>
        <ol className="space-y-2 text-sm text-slate-600">
          <li className="flex gap-2">
            <span className="flex-shrink-0 w-5 h-5 rounded-full bg-primary-100 text-primary-700 text-xs flex items-center justify-center font-semibold">1</span>
            Open a terminal in <code className="bg-slate-100 px-1 rounded text-xs font-mono">bitirme/</code>
          </li>
          <li className="flex gap-2">
            <span className="flex-shrink-0 w-5 h-5 rounded-full bg-primary-100 text-primary-700 text-xs flex items-center justify-center font-semibold">2</span>
            Run <code className="bg-slate-100 px-1 rounded text-xs font-mono">./mvnw spring-boot:run</code>
          </li>
          <li className="flex gap-2">
            <span className="flex-shrink-0 w-5 h-5 rounded-full bg-primary-100 text-primary-700 text-xs flex items-center justify-center font-semibold">3</span>
            Wait for <em>"Started DemoBitirmeApplication"</em> in the logs
          </li>
        </ol>
      </div>

      <button
        onClick={onRetry}
        className="flex items-center gap-2 px-5 py-2.5 bg-primary-600 hover:bg-primary-700 text-white text-sm font-medium rounded-lg transition-colors"
      >
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
            d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
        </svg>
        Retry connection
      </button>
    </div>
  )
}
