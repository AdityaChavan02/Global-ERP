# eSSL relay (Cloudflare Worker, free plan)

One-time setup, from this folder:

    npx wrangler login
    npx wrangler secret put ESSL_ADMS_KEY      # paste the same key the server uses (Secret Manager: ESSL_ADMS_KEY)
    npx wrangler deploy                        # prints https://clusterhr-essl-relay.<you>.workers.dev

Check (must return 200, not a redirect):

    curl -i "http://clusterhr-essl-relay.<you>.workers.dev/iclock/getrequest?SN=TEST"

Terminal: Menu > Comm. > Cloud Server Settings
    Server Mode = ADMS, Enable Domain Name = on,
    Server Address = clusterhr-essl-relay.<you>.workers.dev   (no http://, no port)
Then run Network Diagnosis on that address; it should say "Smooth Network".
