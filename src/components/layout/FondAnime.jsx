// Fond animé derrière tout le Cockpit : un seul triangle, dessiné par la carte graphique en demi-définition à 30 images/s.
// En pause quand l'onglet est caché ; une seule image fixe si l'utilisateur réduit les animations.
import { useEffect, useRef } from 'react'
import { useAmbiance } from '@/lib/ambiance'

const IMAGE_MS = 1000 / 30
const DEFINITION = 0.5
const LARGEUR_MAX = 1100
const MODES = { soie: 0, aurore: 1, braise: 2 }

const VERTEX = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }'
const FRAGMENT = `
precision highp float;
uniform vec2 taille;
uniform float temps;
uniform float mode;
uniform float clair;

float grain(vec2 v) { return fract(sin(dot(v, vec2(12.9898, 78.233))) * 43758.5453); }

void main() {
  vec2 uv = gl_FragCoord.xy / taille;
  vec2 q = (uv - 0.5) * vec2(taille.x / taille.y, 1.0);
  float t = temps * 0.11;
  vec2 v = q * (mode == 1.0 ? vec2(2.6, 0.5) : vec2(1.35, 1.7));
  for (int i = 1; i < 6; i++) {
    float n = float(i);
    v.x += 0.46 / n * cos(n * 1.5 * v.y + t * 1.3 + n * 1.9);
    v.y += 0.46 / n * cos(n * 1.3 * v.x - t + n * 2.7);
  }
  // Un drap plié : chaque pli s'éclaire peu à peu puis retombe net, avec un filet brillant sur l'arête.
  float onde = mode == 1.0 ? v.x * 0.95 : (v.x + v.y * 0.85) * 0.92;
  float phase = fract(onde);
  float arete = smoothstep(1.0, 0.93, phase);
  float pente = pow(phase, 1.7) * arete;
  float crete = smoothstep(0.80, 0.93, phase) * arete;
  // Un second drap, plus large, fait respirer la lumière d'une zone à l'autre.
  float souffle = 0.76 + 0.24 * sin(v.x * 1.1 - v.y * 0.9 + t * 2.0);

  // La lumière du portrait d'origine : cobalt à gauche, orange à droite.
  float cote = smoothstep(-0.55, 0.85, q.x + 0.34 * sin(v.y * 1.2) - 0.18 * q.y);
  float chaud = mode == 2.0 ? cote : cote * 0.8;
  vec3 froid = vec3(0.08, 0.24, 1.0);
  vec3 milieu = mode == 1.0 ? vec3(0.02, 0.45, 0.72) : vec3(0.46, 0.16, 0.78);
  vec3 tiede = mode == 1.0 ? vec3(0.04, 0.72, 0.50) : vec3(1.0, 0.33, 0.10);
  vec3 lumiere = chaud < 0.5 ? mix(froid, milieu, chaud * 2.0) : mix(milieu, tiede, chaud * 2.0 - 1.0);
  vec3 eclat = mix(vec3(0.62, 0.78, 1.0), mode == 1.0 ? vec3(0.66, 1.0, 0.86) : vec3(1.0, 0.80, 0.60), chaud);
  float force = mode == 2.0 ? 0.84 : 0.78;

  vec3 nuit = vec3(0.012, 0.018, 0.05) + lumiere * force * (0.10 + 0.72 * pente * souffle) + eclat * crete * crete * 0.12 * souffle;
  nuit *= 0.66 + 0.34 * smoothstep(1.3, 0.25, length(q));
  vec3 jour = mix(vec3(0.93, 0.95, 0.995), mix(vec3(1.0), lumiere, 0.46), 0.12 + 0.78 * pente * souffle) + 0.07 * crete;

  vec3 c = mix(nuit, jour, clair);
  c += (grain(gl_FragCoord.xy) - 0.5) / 90.0;
  gl_FragColor = vec4(c, 1.0);
}`

function programme(gl) {
  const p = gl.createProgram()
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
    const s = gl.createShader(type)
    gl.shaderSource(s, source)
    gl.compileShader(s)
    gl.attachShader(p, s)
  }
  gl.linkProgram(p)
  return gl.getProgramParameter(p, gl.LINK_STATUS) ? p : null
}

function Toile() {
  const ref = useRef(null)
  useEffect(() => {
    const canvas = ref.current
    const gl = canvas.getContext('webgl', { antialias: false, alpha: false, depth: false, powerPreference: 'low-power' })
    const p = gl && programme(gl)
    // Sans WebGL, le dégradé CSS de .fond-anime reste visible.
    if (!p) { canvas.style.display = 'none'; return }
    canvas.style.display = ''
    gl.useProgram(p)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const position = gl.getAttribLocation(p, 'p')
    gl.enableVertexAttribArray(position)
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0)
    const u = Object.fromEntries(['taille', 'temps', 'mode', 'clair'].map(n => [n, gl.getUniformLocation(p, n)]))
    const calme = window.matchMedia('(prefers-reduced-motion: reduce)')

    let raf = 0
    let dernier = 0
    // Départ au hasard : la scène n'est jamais tout à fait la même à l'ouverture.
    let temps = 20 + Math.random() * 60
    const page = document.documentElement
    const dessiner = () => {
      const { fond, theme, arc } = page.dataset
      gl.uniform2f(u.taille, canvas.width, canvas.height)
      gl.uniform1f(u.temps, temps)
      gl.uniform1f(u.mode, MODES[fond] ?? 0)
      gl.uniform1f(u.clair, theme === 'light' && arc !== 'winter' ? 1 : 0)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
    const boucle = now => {
      raf = requestAnimationFrame(boucle)
      const ecart = now - dernier
      if (ecart < IMAGE_MS - 2) return
      dernier = now
      temps += Math.min(ecart, 100) / 1000
      dessiner()
    }
    const lancer = () => {
      cancelAnimationFrame(raf)
      dessiner()
      if (!document.hidden && !calme.matches) raf = requestAnimationFrame(boucle)
    }
    const tailler = () => {
      const largeur = Math.min(window.innerWidth * DEFINITION, LARGEUR_MAX)
      canvas.width = Math.max(2, Math.round(largeur))
      canvas.height = Math.max(2, Math.round((largeur * window.innerHeight) / window.innerWidth))
      gl.viewport(0, 0, canvas.width, canvas.height)
      dessiner()
    }
    tailler()
    lancer()
    // Thème, Winter Arc ou fond changés : redessiné aussitôt, même en image fixe.
    const reglages = new MutationObserver(dessiner)
    reglages.observe(page, { attributes: true, attributeFilter: ['data-theme', 'data-arc', 'data-fond'] })
    window.addEventListener('resize', tailler)
    document.addEventListener('visibilitychange', lancer)
    calme.addEventListener('change', lancer)
    return () => {
      cancelAnimationFrame(raf)
      reglages.disconnect()
      window.removeEventListener('resize', tailler)
      document.removeEventListener('visibilitychange', lancer)
      calme.removeEventListener('change', lancer)
    }
  }, [])
  return <canvas ref={ref} />
}

export default function FondAnime() {
  const { fond } = useAmbiance()
  return <div className="fond-anime" aria-hidden="true">{fond !== 'aucun' && <Toile />}</div>
}
