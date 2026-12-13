/**
 * Saca el mensaje legible de un error de Axios.
 *
 * El backend responde `{ status, error, message, timestamp }`. Sin esto,
 * `error.message` de Axios dice «Request failed with status code 422», que no
 * le dice nada a quien está en el mostrador: el motivo real («Stock
 * insuficiente para Pargo rojo») viene en el cuerpo.
 */
export function mensajeDeError(e: unknown, respaldo: string): string {
  const delCuerpo = (e as { response?: { data?: { message?: string } } })?.response?.data?.message
  if (typeof delCuerpo === 'string' && delCuerpo.trim() !== '') return delCuerpo
  if (e instanceof Error && e.message !== '' && !e.message.startsWith('Request failed')) return e.message
  return respaldo
}
