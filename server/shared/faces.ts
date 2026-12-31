export interface FaceOption {
    /** Read out to screen readers in the picker, and the name an AI player with this face goes by. */
    label: string;
    /** Behind the picture. */
    color: string;
    /** 32x32 pixel art in client/public/faces. */
    src: string;
}

const TAN = "#d8b98f";
const SAGE = "#9dbcae";
const LILAC = "#c0a9cf";
const GOLD = "#dcb765";
const BLUE = "#a3bad4";
const CLAY = "#d39a8c";

/** Players are sent as a position in this list. Add or remove a line to add or remove a face. */
export const FACES: FaceOption[] = [
    { label: "Ranger", color: SAGE, src: "/faces/Icons_01.png" },
    { label: "Witch", color: GOLD, src: "/faces/Icons_02.png" },
    { label: "Gentleman", color: BLUE, src: "/faces/Icons_03.png" },
    { label: "Bush", color: CLAY, src: "/faces/Icons_04.png" },
    { label: "Frog", color: LILAC, src: "/faces/Icons_05.png" },
    { label: "Wolf", color: CLAY, src: "/faces/Icons_06.png" },
    { label: "Bee", color: BLUE, src: "/faces/Icons_07.png" },
    { label: "Orc", color: GOLD, src: "/faces/Icons_10.png" },
    { label: "Beast", color: SAGE, src: "/faces/Icons_11.png" },
    { label: "Frog King", color: BLUE, src: "/faces/Icons_12.png" },
    { label: "Wizard", color: SAGE, src: "/faces/Icons_13.png" },
    { label: "Knight", color: CLAY, src: "/faces/Icons_14.png" },
    { label: "Lumberjack", color: GOLD, src: "/faces/Icons_15.png" },
    { label: "Redhead", color: SAGE, src: "/faces/Icons_16.png" },
    { label: "Bear", color: SAGE, src: "/faces/Icons_21.png" },
    { label: "Ghoul", color: GOLD, src: "/faces/Icons_22.png" },
    { label: "Toad", color: LILAC, src: "/faces/Icons_23.png" },
    { label: "Skull", color: CLAY, src: "/faces/Icons_24.png" },
    { label: "Golem", color: GOLD, src: "/faces/Icons_26.png" },
    { label: "Turtle", color: BLUE, src: "/faces/Icons_27.png" },
    { label: "Crow", color: TAN, src: "/faces/Icons_28.png" },
    { label: "Gargoyle", color: GOLD, src: "/faces/Icons_29.png" },
    { label: "Boar", color: SAGE, src: "/faces/Icons_30.png" },
    { label: "Rhino", color: GOLD, src: "/faces/Icons_31.png" },
    { label: "Dragon", color: BLUE, src: "/faces/Icons_34.png" },
    { label: "Demon", color: SAGE, src: "/faces/Icons_35.png" },
    { label: "Viking", color: SAGE, src: "/faces/Icons_36.png" },
    { label: "Crab", color: SAGE, src: "/faces/Icons_38.png" },
    { label: "Parrot", color: LILAC, src: "/faces/Icons_39.png" },
    { label: "Bat", color: SAGE, src: "/faces/Icons_40.png" },
];
