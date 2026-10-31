import { Link } from 'react-router-dom'
import { recetasDe } from '../../shared/recetas'
import styles from './RelatedRecipes.module.css'

/**
 * Las recetas que usan este pescado.
 *
 * <p>Mostrar TODAS las recetas en todas las fichas no ayuda a nadie: quien
 * está mirando pargo quiere saber qué hacer con el pargo. Si no hay ninguna
 * para esta especie, la sección no aparece.
 */
export function RelatedRecipes({ productSlug, productName }: {
  productSlug: string
  productName: string
}) {
  const recetas = recetasDe(productSlug)
  if (recetas.length === 0) return null

  return (
    <section className={styles.section} aria-labelledby="recetas-producto">
      <h2 id="recetas-producto" className={styles.title}>
        Recetas con {productName.toLowerCase()}
      </h2>
      <div className={styles.grid}>
        {recetas.map(r => (
          <Link key={r.slug} to={`/recetas/${r.slug}`} className={styles.card}>
            <img src={r.image} alt={r.alt} loading="lazy" decoding="async"
              width={800} height={600} className={styles.image} />
            <div className={styles.body}>
              <span className={styles.time}>{r.time}</span>
              <h3 className={styles.name}>{r.title}</h3>
            </div>
          </Link>
        ))}
      </div>
    </section>
  )
}
