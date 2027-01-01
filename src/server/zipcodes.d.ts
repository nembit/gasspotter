declare module "zipcodes" {
  namespace zipcodes {
    interface ZipCode {
      zip: string;
      latitude: number;
      longitude: number;
      city: string;
      state: string;
      country: string;
    }
  }
  const zipcodes: {
    codes: Record<string, zipcodes.ZipCode>;
    states: { abbr: Record<string, string> };
  };
  export = zipcodes;
}
