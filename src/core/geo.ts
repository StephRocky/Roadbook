export const haversineKm = (a: { lng: number; lat: number }, b: { lng: number; lat: number }) => {
  const R = 6371, r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h))
}
export const totalRouteDistanceKm = (list: { lng: number; lat: number }[]) => {
  let t = 0
  for (let i = 0; i < list.length - 1; i++) t += haversineKm(list[i], list[i + 1])
  return +t.toFixed(2)
}
