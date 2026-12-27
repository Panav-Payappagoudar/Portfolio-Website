import fs from 'fs/promises';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function generateOGImage() {
    console.log('Generating OG Image...');

    const manropeBoldPath = path.join(__dirname, '..', 'node_modules', '@fontsource', 'manrope', 'files', 'manrope-latin-700-normal.woff');
    const interRegPath = path.join(__dirname, '..', 'node_modules', '@fontsource', 'inter', 'files', 'inter-latin-400-normal.woff');
    const interMedPath = path.join(__dirname, '..', 'node_modules', '@fontsource', 'inter', 'files', 'inter-latin-500-normal.woff');
    const ensoPath = path.join(__dirname, '..', 'public', 'android-chrome-192x192.png');

    const [fontBoldBuffer, fontRegBuffer, fontMedBuffer, ensoBuffer] = await Promise.all([
        fs.readFile(manropeBoldPath),
        fs.readFile(interRegPath),
        fs.readFile(interMedPath),
        fs.readFile(ensoPath),
    ]);
    const ensoDataUri = `data:image/png;base64,${ensoBuffer.toString('base64')}`;

    const svg = await satori(
        {
            type: 'div',
            props: {
                style: {
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    width: '100%',
                    height: '100%',
                    backgroundColor: '#F6F6F5',
                    fontFamily: 'Inter',
                    color: '#0B0B0C',
                    padding: '80px 92px',
                    border: '1px solid rgba(11, 11, 12, 0.09)',
                },
                children: [
                    {
                        type: 'div',
                        props: {
                            style: {
                                display: 'flex',
                                alignItems: 'center',
                                gap: '18px',
                            },
                            children: [
                                {
                                    type: 'div',
                                    props: {
                                        style: {
                                            display: 'flex',
                                            width: '28px',
                                            height: '1px',
                                            backgroundColor: 'rgba(10, 10, 10, 0.3)',
                                        },
                                        children: ''
                                    }
                                },
                                {
                                    type: 'div',
                                    props: {
                                        style: {
                                            display: 'flex',
                                            fontSize: 15,
                                            fontWeight: 500,
                                            letterSpacing: '0.14em',
                                            textTransform: 'uppercase',
                                            color: '#6E6E74',
                                        },
                                        children: 'Panav Payappagoudar · Software & Applied AI'
                                    }
                                }
                            ]
                        }
                    },
                    {
                        type: 'div',
                        props: {
                            style: {
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '20px',
                            },
                            children: [
                                {
                                    type: 'div',
                                    props: {
                                        style: {
                                            display: 'flex',
                                            fontFamily: 'Manrope',
                                            fontSize: 68,
                                            fontWeight: 700,
                                            letterSpacing: '-0.038em',
                                            color: '#0B0B0C',
                                            lineHeight: 1.05,
                                        },
                                        children: 'Applied AI, distributed systems, and product engineering.'
                                    }
                                },
                                {
                                    type: 'div',
                                    props: {
                                        style: {
                                            display: 'flex',
                                            fontSize: 24,
                                            fontWeight: 400,
                                            color: '#4A4A4F',
                                            letterSpacing: '-0.01em',
                                        },
                                        children: 'Partnering with founders and engineering teams to ship reliable software.'
                                    }
                                }
                            ]
                        }
                    },
                    {
                        type: 'div',
                        props: {
                            style: {
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                width: '100%',
                                paddingTop: '28px',
                                borderTop: '1px solid rgba(10, 10, 10, 0.11)',
                            },
                            children: [
                                {
                                    type: 'div',
                                    props: {
                                        style: {
                                            display: 'flex',
                                            gap: '24px',
                                        },
                                        children: [
                                            'Work',
                                            'Experience',
                                            'Achievements',
                                            'About'
                                        ].map(label => ({
                                            type: 'div',
                                            props: {
                                                style: {
                                                    display: 'flex',
                                                    fontSize: 13,
                                                    fontWeight: 500,
                                                    letterSpacing: '0.12em',
                                                    textTransform: 'uppercase',
                                                    color: '#6E6E74',
                                                    marginRight: '18px',
                                                },
                                                children: label
                                            }
                                        }))
                                    }
                                },
                                {
                                    type: 'div',
                                    props: {
                                        style: {
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '12px',
                                        },
                                        children: [
                                            {
                                                type: 'img',
                                                props: {
                                                    src: ensoDataUri,
                                                    width: 26,
                                                    height: 26,
                                                    style: {
                                                        width: '26px',
                                                        height: '26px',
                                                        objectFit: 'contain',
                                                    },
                                                },
                                            },
                                            {
                                                type: 'div',
                                                props: {
                                                    style: {
                                                        display: 'flex',
                                                        fontFamily: 'Manrope',
                                                        fontSize: 20,
                                                        fontWeight: 700,
                                                        color: '#0B0B0C',
                                                        letterSpacing: '-0.025em',
                                                    },
                                                    children: 'panav.xyz',
                                                },
                                            },
                                        ],
                                    },
                                }
                            ]
                        }
                    }
                ]
            }
        },
        {
            width: 1200,
            height: 630,
            fonts: [
                {
                    name: 'Manrope',
                    data: fontBoldBuffer,
                    weight: 700,
                    style: 'normal',
                },
                {
                    name: 'Inter',
                    data: fontRegBuffer,
                    weight: 400,
                    style: 'normal',
                },
                {
                    name: 'Inter',
                    data: fontMedBuffer,
                    weight: 500,
                    style: 'normal',
                }
            ],
        },
    );

    const resvg = new Resvg(svg, {
        background: '#F6F6F5',
        fitTo: {
            mode: 'width',
            value: 1200,
        },
    });

    const pngData = resvg.render();
    const pngBuffer = pngData.asPng();

    const outPath = path.join(__dirname, '..', 'public', 'og-image.png');
    await fs.writeFile(outPath, pngBuffer);

    console.log(`[SUCCESS] OG Image generated at ${outPath}`);
}

generateOGImage().catch(console.error);
