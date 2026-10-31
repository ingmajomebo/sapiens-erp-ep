import type { SpecRow } from '../../api/types'
import styles from './SpeciesSheet.module.css'

/**
 * La tabla de datos de la especie.
 *
 * <p>Responde lo que una foto no puede: qué pez es, de dónde viene, cuándo
 * hay, cómo llega limpio y qué alérgenos tiene. Es el bloque que convierte
 * una ficha bonita en una ficha en la que alguien se atreve a comprar un
 * pescado que no conoce.
 *
 * <p>Si no hay datos no se renderiza nada. Una tabla con tres filas y siete
 * huecos se lee como descuido, no como información parcial.
 */
export function SpeciesSheet({ rows }: { rows: SpecRow[] }) {
  if (rows.length === 0) return null

  return (
    <section className={styles.section} aria-labelledby="ficha-especie">
      <h2 id="ficha-especie" className={styles.title}>Ficha de la especie</h2>
      <dl className={styles.list}>
        {rows.map(row => (
          <div key={row.key} className={styles.row}>
            <dt className={styles.label}>{row.label}</dt>
            <dd className={styles.value}>{row.values.join(' · ')}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
