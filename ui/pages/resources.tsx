import DirectoryShell from '@/components/directory/DirectoryShell'
import LinkList from '@/components/directory/LinkList'
import WebsiteHead from '@/components/layout/Head'
import { NoticeFooter } from '@/components/layout/NoticeFooter'

const GROUPS = [
  {
    heading: 'Space data',
    items: [
      {
        title: "NASA's Planetary Data System (PDS)",
        note: "Data from NASA's planetary missions, observations and lab measurements.",
        href: 'https://pds.jpl.nasa.gov/',
      },
      {
        title: "NASA's Image Archive",
        note: "NASA's photos, video and audio.",
        href: 'https://images.nasa.gov/',
      },
      {
        title: 'Celestrak',
        note: 'Orbits and tracking data for satellites.',
        href: 'https://celestrak.org/',
      },
      {
        title: 'Asterank',
        note: 'Asteroids, and what mining them might be worth.',
        href: 'https://www.asterank.com/',
      },
      {
        title: "NASA's Solar System Treks",
        note: 'Explore maps of the Moon, Mars and other worlds.',
        href: 'https://trek.nasa.gov/',
      },
      {
        title: "JPL's HORIZONS",
        note: 'Exact positions of planets, moons, asteroids and spacecraft.',
        href: 'https://ssd.jpl.nasa.gov/horizons.cgi',
      },
      {
        title: 'Launch Library 2',
        note: 'Past and upcoming launches, with an API.',
        href: 'https://thespacedevs.com/llapi',
      },
    ],
  },
  {
    heading: 'Maps and Earth observation',
    items: [
      {
        title: 'Rasdaman',
        note: 'A database for large grids, such as satellite images.',
        href: 'http://www.rasdaman.org/',
      },
      {
        title: 'SciDB',
        note: 'A database for scientific data.',
        href: 'http://www.paradigm4.com/',
      },
      {
        title: 'Satpy',
        note: 'Python library for weather satellite data.',
        href: 'https://satpy.readthedocs.io/',
      },
      {
        title: 'pyroSAR',
        note: 'Python tools for processing radar satellite data.',
        href: 'https://github.com/johntruckenbrodt/pyroSAR',
      },
      {
        title: 'Orbit-predictor',
        note: 'Python library that predicts orbits and satellite passes.',
        href: 'https://github.com/satellogic/orbit-predictor',
      },
      {
        title: 'SNAP',
        note: "ESA's app for processing Sentinel satellite images.",
        href: 'https://step.esa.int/main/download/snap-download/',
      },
      {
        title: 'PolSARpro',
        note: "ESA's toolbox for polarimetric radar data.",
        href: 'https://earth.esa.int/web/polsarpro',
      },
    ],
  },
  {
    heading: 'Agency software and standards',
    items: [
      {
        title: 'NASA Open Source Software',
        note: 'Code that NASA has released.',
        href: 'https://code.nasa.gov/',
      },
      {
        title: 'NASA Technical Standards',
        note: 'The engineering standards NASA works to.',
        href: 'https://standards.nasa.gov/',
      },
      {
        title: 'ESA Open Source Resources',
        note: "ESA's list of open source software for working with satellite signals.",
        href: 'https://www.esa.int/Enabling_Support/Space_Engineering_Technology/Radio_Frequency_Systems/Open_Source_Software_Resources_for_Space_Downstream_Applications',
      },
      {
        title: 'GeneLab',
        note: 'What spaceflight does to living things, in open data.',
        href: 'https://genelab.nasa.gov/',
      },
    ],
  },
  {
    heading: 'Simulation',
    items: [
      {
        title: 'Orekit',
        note: 'Java library for orbits and spacecraft dynamics.',
        href: 'https://www.orekit.org/',
      },
      {
        title: 'OpenSpace',
        note: 'Fly through a 3D map of the known universe.',
        href: 'https://www.openspaceproject.com/',
      },
      {
        title: 'GAMA Platform',
        note: 'Build simulations of many agents moving through real places.',
        href: 'https://gama-platform.org/',
      },
      {
        title: 'Python in Heliophysics Community (PyHC)',
        note: 'Python packages for studying the Sun and its effects.',
        href: 'https://heliopython.org/',
      },
    ],
  },
  {
    heading: 'News',
    items: [
      {
        title: 'SpaceNews',
        note: 'News on the space business and policy.',
        href: 'https://spacenews.com/',
      },
      {
        title: 'Space.com',
        note: 'Space news, launches and skywatching.',
        href: 'https://www.space.com/',
      },
    ],
  },
  {
    heading: 'Community and learning',
    items: [
      {
        title: 'MIT Space Exploration Initiative',
        note: "MIT Media Lab's space research projects.",
        href: 'https://www.media.mit.edu/groups/space-exploration/overview/',
      },
      {
        title: 'Space Stack Exchange',
        note: 'Ask space questions, and get answers from engineers.',
        href: 'https://space.stackexchange.com/',
      },
      {
        title: 'NASA Astronaut Appearances',
        note: 'Ask for an astronaut to speak at your event.',
        href: 'https://www.nasa.gov/humans-in-space/astronauts/request-astronaut-appearance/',
      },
      {
        title: 'Astronautics Institute',
        note: 'Teaches astronautics and space technology.',
        href: 'https://astronauticsinstitute.org/',
      },
      {
        title: 'B2 Science: Center for Human Space Exploration',
        note: 'Research on people living in space.',
        href: 'https://www.b2science.org/center-human-space-exploration-chase',
      },
      {
        title: 'DeSci World',
        note: 'A directory of decentralized science projects.',
        href: 'https://desci.world/',
      },
      {
        title: 'AuraSci',
        note: 'A platform for decentralized science.',
        href: 'https://aurasci.xyz/',
      },
      {
        title: "Yuri's Night",
        note: 'Parties around the world each April for the first human spaceflight.',
        href: 'https://yurisnight.net/',
      },
      {
        title: 'Space for Humanity',
        note: 'A nonprofit that sends ordinary people to space.',
        href: 'https://spaceforhumanity.org/',
      },
      {
        title: 'Space Talent',
        note: 'Jobs in the space industry.',
        href: 'https://www.spacetalent.org/',
      },
      {
        title: 'The Planetary Society',
        note: 'A nonprofit that speaks up for space exploration.',
        href: 'https://www.planetary.org/',
      },
      {
        title: 'National Test Pilot School',
        note: 'Trains test pilots and flight test engineers in California.',
        href: 'https://ntps.edu/',
      },
      {
        title: 'International Test Pilots School Canada',
        note: 'Trains test pilots in Ontario.',
        href: 'https://itpscanada.com/',
      },
      {
        title: 'Karman Project',
        note: 'A fellowship for people leading in space.',
        href: 'https://www.karmanproject.org/',
      },
      {
        title: 'Telecommunications, Satellites, and Space Exploration',
        note: 'An introduction to how satellites are used.',
        href: 'https://www.ooma.com/blog/telecommunications-satellites-and-space-exploration/',
      },
    ],
  },
  {
    heading: 'Organizations',
    items: [
      {
        title: 'International Astronautical Federation (IAF)',
        note: 'Runs the International Astronautical Congress every year.',
        href: 'https://www.iafastro.org/',
      },
      {
        title: 'Space Foundation',
        note: 'A nonprofit for space education and the space industry.',
        href: 'https://www.spacefoundation.org/',
      },
      {
        title: 'Space Angels',
        note: 'Investors in space startups.',
        href: 'https://www.spaceangels.com/',
      },
    ],
  },
  {
    heading: 'Industry',
    items: [
      {
        title: 'NASA Electronic Parts and Packaging (NEPP)',
        note: "NASA's guide to wire that works in space.",
        href: 'https://nepp.nasa.gov/npsl/Wire/stranded_wire.htm',
      },
      {
        title: 'Survival Systems Inc.',
        note: 'Survival training and equipment.',
        href: 'https://www.survivalsystemsinc.com/',
      },
      {
        title: 'SpaceCrew Directory',
        note: 'A list of space companies.',
        href: 'https://spacecrew.com/space-companies',
      },
      {
        title: 'Rocket Launch Directory',
        note: 'Companies that launch rockets.',
        href: 'https://rocketlaunch.org/launch-providers',
      },
      {
        title: 'Space Bandits',
        note: 'A community of space fans and professionals.',
        href: 'https://www.spacebandits.io/',
      },
    ],
  },
  {
    heading: 'More lists',
    items: [
      {
        title: 'Awesome Space',
        note: 'Code, data and links for space developers.',
        href: 'https://github.com/orbitalindex/awesome-space',
      },
      {
        title: 'Awesome Geospatial',
        note: 'Software, data and links for mapping.',
        href: 'https://github.com/sacridini/Awesome-Geospatial',
      },
    ],
  },
]

export default function Resources() {
  return (
    <>
      <WebsiteHead
        title="Resources"
        description="Data, software, news and communities for people working on space."
      />
      <DirectoryShell
        title="Resources"
        intro="Data, software and communities for people working on space."
        artwork="/assets/home-print/map-lines.webp"
      >
        {GROUPS.map((group) => (
          <LinkList key={group.heading} {...group} />
        ))}
      </DirectoryShell>
      <NoticeFooter
        defaultTitle="Know a good one?"
        defaultDescription="Tell us on Discord and we'll add it."
        defaultButtonText="Open Discord"
        defaultButtonLink="https://moondao.com/discord"
        citizenTitle="Know a good one?"
        citizenDescription="Tell us on Discord and we'll add it."
        citizenButtonText="Open Discord"
        citizenButtonLink="https://moondao.com/discord"
        isFullwidth
      />
    </>
  )
}
