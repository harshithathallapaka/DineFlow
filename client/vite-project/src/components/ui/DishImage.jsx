import { useEffect, useState } from 'react'
import { FALLBACK_DISH_IMAGE, getDishImageByName, resolveMenuImageUrl } from '../../utils/menuImages'

export default function DishImage({
  item,
  src,
  alt = '',
  width = 760,
  className = '',
  style = {},
  loading = 'lazy'
}) {
  const resolved = src || resolveMenuImageUrl(item?.image, width, item)
  const fallback = getDishImageByName(item?.name || alt, item?.category) || FALLBACK_DISH_IMAGE
  const [currentSrc, setCurrentSrc] = useState(resolved || fallback)

  useEffect(() => {
    setCurrentSrc(resolved || fallback)
  }, [resolved, fallback])

  return (
    <img
      src={currentSrc}
      alt={alt}
      loading={loading}
      decoding="async"
      className={className}
      style={{ display: 'block', objectFit: 'cover', backgroundColor: 'var(--raised)', ...style }}
      onError={() => {
        if (currentSrc !== fallback) setCurrentSrc(fallback)
        else if (currentSrc !== FALLBACK_DISH_IMAGE) setCurrentSrc(FALLBACK_DISH_IMAGE)
      }}
    />
  )
}
