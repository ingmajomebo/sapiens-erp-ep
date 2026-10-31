/**
 * Las recetas del Pacífico.
 *
 * <p>Viven aquí y no en el backend porque hoy son tres y las escribe la marca,
 * no el catálogo. Lo que sí necesitan es decir de qué especie son: sin eso, la
 * ficha de producto no puede ofrecer "recetas con este pescado" y tendría que
 * mostrar las tres a todo el mundo, que es lo mismo que no ofrecer nada.
 *
 * <p>`especies` usa los slugs de grupo del catálogo ("pargo", "camaron"). Si
 * una receta no corresponde a ningún producto, se deja vacío y simplemente no
 * aparece en ninguna ficha.
 */
export interface Receta {
  slug: string
  title: string
  time: string
  image: string
  alt: string
  especies: string[]
}

export const RECETAS: Receta[] = [
  {
    slug: 'encocado-de-pargo', title: 'Encocado de pargo', time: '40 min',
    image: '/img/receta-encocado-de-pargo.jpg',
    alt: 'Encocado de pargo en salsa de coco servido en cazuela de barro',
    especies: ['pargo'],
  },
  {
    slug: 'ceviche-de-camaron', title: 'Ceviche de camarón del Pacífico', time: '25 min',
    image: '/img/receta-ceviche-de-camaron.jpg',
    alt: 'Ceviche de camarón del Pacífico con cebolla morada y cilantro',
    especies: ['camaron'],
  },
  {
    slug: 'arroz-con-jaiba', title: 'Arroz con jaiba', time: '50 min',
    image: '/img/receta-arroz-con-jaiba.jpg',
    alt: 'Arroz con jaiba servido en olla de barro',
    especies: ['jaiba'],
  },
]

/** Las recetas que usan este grupo de producto. Vacío si no hay ninguna. */
export function recetasDe(slugProducto: string): Receta[] {
  return RECETAS.filter(r => r.especies.includes(slugProducto))
}
