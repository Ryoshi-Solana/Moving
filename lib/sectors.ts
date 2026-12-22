/**
 * Coins that tend to be traded as a group. A short hand-kept list of clear
 * members only; a coin outside it simply gets no peer comparison.
 */
const SECTORS: Array<{ name: string; coins: string[] }> = [
  { name: 'Privacy coins', coins: ['ZEC', 'XMR', 'DASH', 'ZEN', 'SCRT', 'ROSE'] },
  { name: 'Memecoins', coins: ['DOGE', 'SHIB', 'PEPE', 'BONK', 'WIF', 'FLOKI', 'PENGU', 'TRUMP', 'FARTCOIN', 'POPCAT', 'TOSHI', 'SPX', 'TURBO', 'MOODENG', 'PNUT', 'GIGA'] },
  { name: 'DeFi coins', coins: ['UNI', 'AAVE', 'CRV', 'COMP', 'SKY', 'SNX', 'LDO', 'PENDLE', 'SUSHI', 'MORPHO', 'RAY', 'AERO', 'CAKE', '1INCH', 'YFI', 'JUP', 'ENA'] },
  { name: 'AI coins', coins: ['TAO', 'FET', 'RENDER', 'AKT', 'VIRTUAL', 'GRASS', 'KAITO', 'ARKM', 'IO', 'WLD'] },
  { name: 'Ethereum layer-2 coins', coins: ['ARB', 'OP', 'STRK', 'ZK', 'POL', 'METIS', 'LINEA', 'MNT', 'IMX'] },
  { name: 'Storage and device-network coins', coins: ['FIL', 'AR', 'HNT', 'GEOD', 'IOTX', 'STORJ'] },
  { name: 'Gaming coins', coins: ['AXS', 'SAND', 'MANA', 'GALA', 'APE', 'ILV', 'SUPER', 'BEAM', 'PRIME', 'BIGTIME'] },
  { name: 'Real-world-asset coins', coins: ['ONDO', 'PLUME', 'CFG', 'SYRUP'] },
  { name: 'Payment coins', coins: ['XRP', 'XLM', 'LTC', 'BCH', 'HBAR', 'ALGO'] }
];

/** The group a coin belongs to and the other members. */
export function peersOf(symbol: string): { name: string; peers: string[] } | null {
  const sector = SECTORS.find((s) => s.coins.includes(symbol.toUpperCase()));
  return sector ? { name: sector.name, peers: sector.coins.filter((c) => c !== symbol.toUpperCase()) } : null;
}
