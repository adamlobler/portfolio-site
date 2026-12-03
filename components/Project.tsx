import Img from "./Img";
import { StaticImageData } from "next/image";
import React from "react";
import { ArrowRightIcon } from "@heroicons/react/24/solid";
import { Parallax } from "./client/Parallax";
import Tag from "./ui/Tag";

type Props = {
  path?: string;
  title: string;
  link?: string;
  tags: string[];
  description: string;
  desktopImage: StaticImageData;
  mobileImage: StaticImageData;
  size: "large" | "small";
};

/**
 * The two images were `alt="desktop_image"` and `alt="mobile_image"` — the
 * same two filename-shaped strings on all fourteen cards, on both `/` and
 * `/works`, so the homepage shipped eight images whose descriptions were
 * identical and described nothing. They are built from the title now.
 */
const Project: React.FC<Props> = (props) => {
  return (
    <div className="group space-y-8 mx-[-24px] lg:mx-auto">
      <Parallax
        className="hidden xl:block"
        speed={8}
        scale={[1.1, 1, "easeOutCubic"]}
        opacity={[0.4, 1, "easeOutCubic"]}
      >
        <Img
          src={props.desktopImage}
          alt={`${props.title} — desktop view`}
          className={`${
            props.size == "large"
              ? "hidden xl:flex transition-all duration-500 group-hover:scale-[1.01]"
              : "hidden"
          }`}
          sizes="1216px"
        />
      </Parallax>
      <Img
        src={props.mobileImage}
        alt={`${props.title} — mobile view`}
        className={`${
          props.size == "large"
            ? "flex xl:hidden overflow-hidden ease-in-out duration-500 border border-border-subtle "
            : "flex overflow-hidden ease-in-out duration-500 border border-border-subtle "
        }`}
        sizes="(max-width: 1028px) 85vw, 896px"
      />
      <div className="flex flex-col items-start space-y-4 px-4 md:px-0">
        <div className="flex space-x-4 items-center">
          <h2 className="text-h5 text-content-primary md:text-h2 text-left lg:mr-6">
            {props.title}
          </h2>
          {props.size == "large" && (props.path || props.link) ? (
            <ArrowRightIcon className="h-12 w-12 hidden lg:block text-accent-default group-hover:ml-6 transition-all duration-500" />
          ) : (
            ""
          )}
        </div>
        <div className="flex flex-row flex-wrap gap-inline-xs">
          {props.tags.map((tag) => (
            <Tag key={tag}>{tag}</Tag>
          ))}
        </div>
        <p
          className={`${
            props.size == "large"
              ? "text-subtitle2 max-w-4xl md:text-subtitle1 text-content-secondary text-left"
              : "text-subtitle2 max-w-4xl text-content-secondary text-left"
          }`}
        >
          {props.description}
        </p>
      </div>
    </div>
  );
};

export default Project;
