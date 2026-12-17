// Kopiera till conf/dbconfig.js (eller lägg in sektionerna i Origo Servers ordinarie conf/dbconfig.js).
// Miljövariabler (t.ex. via .env) har företräde framför standardvärdena nedan.
module.exports = {
  limit: 10,
  connectors: {
    fbfir: {
      mssql: {
        user: process.env.STINGET_FBFIR_USER || 'fbfir_user',
        password: process.env.STINGET_FBFIR_PASSWORD || 'fbfir_password',
        connectString: process.env.STINGET_FBFIR_SERVER || 'sqlserver.example.local',
        database: process.env.STINGET_FBFIR_DATABASE || 'fbfir',
        trustServerCertificate: process.env.STINGET_FBFIR_TRUST_CERT !== 'false'
      }
    },
    kulprog: {
      pg: {
        user: process.env.STINGET_KULPROG_USER || 'kulprog_user',
        password: process.env.STINGET_KULPROG_PASSWORD || 'kulprog_password',
        connectString: process.env.STINGET_KULPROG_HOST || 'localhost',
        database: process.env.STINGET_KULPROG_DATABASE || 'kulprogdb',
        port: parseInt(process.env.STINGET_KULPROG_PORT, 10) || 5432
      }
    }
  },
  models: {
    kid: {
      folkbokforda: {
        table: 'TF_KID_INV_BELADR_BYG_V2',
        schema: 'dbo',
        database: 'fbfir',
        uuidField: 'UUID_FASTIGHET_FOLKB'
      }
    },
    lagenhet: {
      lagenheter: {
        table: 'OV_FB_LGH_BYG_V2',
        schema: 'dbo',
        database: 'fbfir',
        uuidField: 'UuidFastighet',
        byggnadUuidField: 'UuidByggnad',
        adressplatsUuidField: 'UuidAdressplats',
        entreUuidField: 'UuidEntre',
        lagenhetUuidField: 'UuidLagenhet',
        typField: 'Lagenhetskategori'
      }
    },
    fir: {
      fastighetsagare: {
        table: 'TF_FAST_BELADR_AGARE_V1',
        schema: 'dbo',
        database: 'fbfir',
        uuidField: 'UUID_FASTIGHET'
      }
    },
    kulprog: {
      fastigheter: {
        table: 'fastigheter',
        schema: 'public',
        uuidField: 'uuid',
        geomField: 'geom',
        database: 'kulprogdb'
      },
      byggnad: {
        table: 'byggnad',
        schema: 'public',
        database: 'kulprogdb'
      },
      miljo: {
        table: 'miljo',
        schema: 'public',
        database: 'kulprogdb'
      },
      byggnadBilder: {
        table: 'byggnad_bilder',
        schema: 'public',
        database: 'kulprogdb'
      },
      miljoBilder: {
        table: 'miljo_bilder',
        schema: 'public',
        database: 'kulprogdb'
      }
    }
  }
};
