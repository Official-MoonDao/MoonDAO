import type { GetStaticProps } from 'next'
import HomeStage from '@/components/moonbase/stills/HomeStage'

export default HomeStage

// Only there to be photographed by scripts/home-moonbase-stills.mjs on a dev server.
export const getStaticProps: GetStaticProps = async () =>
  process.env.NODE_ENV === 'production' ? { notFound: true } : { props: {} }
