import { Container } from '../../../shared/components/Container'
import { Section } from '../../../shared/components/Section'
import { RECETAS } from '../../../shared/recetas'
import styles from './Recipes.module.css'

export function Recipes() {
  return (
    <Section id="recetas" tone="cream" aria-labelledby="recetas-title">
      <Container>
        <div className={styles.head}>
          <h2 id="recetas-title">Recetas del Pacífico</h2>
        </div>
        <div className={styles.grid}>
          {RECETAS.map(recipe => (
            <article key={recipe.slug} className={styles.card}>
              <div className={styles.media}>
                <img src={recipe.image} alt={recipe.alt} width={1200} height={800}
                  loading="lazy" className={styles.image} />
                <span className={styles.time}>{recipe.time}</span>
              </div>
              <h3 className={styles.title}>{recipe.title}</h3>
              <div className={styles.link}>Ver receta →</div>
            </article>
          ))}
        </div>
      </Container>
    </Section>
  )
}
