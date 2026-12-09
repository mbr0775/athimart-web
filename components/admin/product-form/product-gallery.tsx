"use client";


import {
  ProductImageUploader,
} from "../product-image-uploader";



export interface ProductGalleryProps {

  initialUrls?: string[];
  allowEmpty?: boolean;
  initialAttributes?: Record<string, unknown>;

}



export default function ProductGallery({

  initialUrls = [],
  allowEmpty = false,
  initialAttributes,

}: ProductGalleryProps) {


  return (

    <section
      className="
        space-y-4
      "
    >


      <div>

        <p
          className="
            athimart-label
          "
        >
          Product Images
        </p>


        <p
          className="
            mt-1
            text-xs
            text-[var(--text-soft)]
          "
        >
          Upload product images displayed in the marketplace.
        </p>


      </div>



      <ProductImageUploader

        initialUrls={initialUrls}
        initialAttributes={initialAttributes}

        maximumImages={6}
        allowEmpty={allowEmpty}

      />


    </section>

  );

}
