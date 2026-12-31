import { useState } from 'react'
import type { WindowManipulationMode } from '@shared/types'

// Slight non-zero alpha keeps Windows DWM hit-testing active across 100% of each transparent strip.
const HIT_BG = 'rgba(128, 128, 128, 0.01)'

export function EdgeHandleApp() {
  const params = new URLSearchParams(window.location.search)
  const sessionId = params.get('sessionId') ?? ''
  const side = params.get('side') ?? 'top'
  const [hovered, setHovered] = useState(false)

  const begin = (mode: WindowManipulationMode) => (e: React.MouseEvent) => {
    if (e.button !== 0 || !sessionId) return
    e.preventDefault()
    void window.mirrodeck.beginWindowManipulation(sessionId, mode)
  }

  if (side === 'left') {
    return (
      <div
        onMouseDown={begin('w')}
        style={{
          width: '100vw',
          height: '100vh',
          background: HIT_BG,
          cursor: 'ew-resize'
        }}
      />
    )
  }

  if (side === 'right') {
    return (
      <div
        onMouseDown={begin('e')}
        style={{
          width: '100vw',
          height: '100vh',
          background: HIT_BG,
          cursor: 'ew-resize'
        }}
      />
    )
  }

  if (side === 'bottom') {
    return (
      <div
        style={{
          display: 'flex',
          width: '100vw',
          height: '100vh',
          background: HIT_BG
        }}
      >
        <div
          onMouseDown={begin('sw')}
          style={{ width: 18, height: '100%', cursor: 'nesw-resize', flexShrink: 0 }}
        />
        <div
          onMouseDown={begin('s')}
          style={{ flex: 1, height: '100%', cursor: 'ns-resize' }}
        />
        <div
          onMouseDown={begin('se')}
          style={{ width: 18, height: '100%', cursor: 'nwse-resize', flexShrink: 0 }}
        />
      </div>
    )
  }

  // Top strip: NW/NE corners + top 4px N resize + sleek drag pill to move borderless window
  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: 'flex',
        width: '100vw',
        height: '100vh',
        background: HIT_BG
      }}
    >
      <div
        onMouseDown={begin('nw')}
        style={{ width: 18, height: '100%', cursor: 'nwse-resize', flexShrink: 0 }}
      />
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', height: '100%' }}>
        <div
          onMouseDown={begin('n')}
          style={{ height: 4, width: '100%', cursor: 'ns-resize' }}
        />
        <div
          onMouseDown={begin('move')}
          style={{
            flex: 1,
            width: '100%',
            cursor: 'grab',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}
        >
          <div
            style={{
              width: 56,
              height: 4,
              borderRadius: 999,
              background: hovered ? 'rgba(99, 110, 224, 0.92)' : 'rgba(255, 255, 255, 0.58)',
              boxShadow: '0 1px 4px rgba(0, 0, 0, 0.35)',
              transition: 'background 150ms ease, transform 150ms ease',
              transform: hovered ? 'scaleX(1.12)' : 'scaleX(1)'
            }}
          />
        </div>
      </div>
      <div
        onMouseDown={begin('ne')}
        style={{ width: 18, height: '100%', cursor: 'nesw-resize', flexShrink: 0 }}
      />
    </div>
  )
}
