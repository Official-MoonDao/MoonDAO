import { createThirdwebClient } from 'thirdweb'

const client = createThirdwebClient({
  clientId: process.env.NEXT_PUBLIC_THIRDWEB_CLIENT_ID as string,
  config: {
    rpc: {
      // Every read waits out this window before it is sent, and reads that depend
      // on each other wait again at each step. Reads from one render still land in
      // the same batch at this size.
      batchTimeoutMs: 50,
      maxBatchSize: 50,
      fetch: {
        requestTimeoutMs: 5000,
      },
    },
  },
})

export default client
