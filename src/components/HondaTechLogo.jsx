'use client';

import React from 'react';

export function HondaTechLogo({ customLogoData, shopName }) {
  return (
    <div className="relative shrink-0">
      {customLogoData ? (
        <img
          src={customLogoData}
          alt={`${shopName || 'HONDA TECH'} Logo`}
          className="w-24 h-24 sm:w-32 sm:h-32 object-contain rounded-xl border-2 border-amber-500/40 shadow-lg bg-slate-950/60"
        />
      ) : (
        <div className="w-24 h-24 sm:w-32 sm:h-32 flex items-center justify-center">
          <svg
            viewBox="0 0 240 240"
            className="w-full h-full drop-shadow-md"
            xmlns="http://www.w3.org/2000/svg"
            aria-label="HONDA TECH Crest Logo"
          >
            <rect x="4" y="4" width="232" height="232" rx="28" fill="#b43415" />
            <polygon
              points="120,14 205,62 205,178 120,226 35,178 35,62"
              fill="#172a45"
              stroke="#172a45"
              strokeWidth="6"
              strokeLinejoin="round"
            />
            <polygon
              points="120,21 198,66 198,174 120,219 42,174 42,66"
              fill="none"
              stroke="#f8fafc"
              strokeWidth="4"
              strokeLinejoin="round"
            />
            <polygon
              points="120,26 193,69 193,171 120,214 47,171 47,69"
              fill="#fba92c"
              stroke="#172a45"
              strokeWidth="3"
              strokeLinejoin="round"
            />
            <polygon points="120,33 123,41 131,41 125,46 127,54 120,49 113,54 115,46 109,41 117,41" fill="#b43415" />
            <polygon points="98,43 100,48 106,48 101,51 103,57 98,53 93,57 95,51 90,48 96,48" fill="#b43415" />
            <polygon points="142,43 144,48 150,48 145,51 147,57 142,53 137,57 139,51 134,48 140,48" fill="#b43415" />
            <g fill="#172a45" fontFamily="Inter, sans-serif" fontWeight="900" fontSize="11" textAnchor="middle">
              <text x="61" y="75">E</text>
              <text x="61" y="88">S</text>
              <text x="61" y="101">T</text>
              <text x="61" y="114">D</text>
            </g>
            <g fill="#172a45" fontFamily="Inter, sans-serif" fontWeight="900" fontSize="11" textAnchor="middle">
              <text x="179" y="75">1</text>
              <text x="179" y="88">9</text>
              <text x="179" y="101">9</text>
              <text x="179" y="114">7</text>
            </g>
            <g fill="#172a45">
              <circle cx="85" cy="105" r="11" />
              <circle cx="150" cy="105" r="11" />
              <path d="M72,102 Q80,86 94,94 L103,64 L95,62 Q92,57 98,55 L108,58 L106,65 L103,95 L132,95 C128,82 122,76 122,72 L145,70 L145,75 L158,75 L160,82 C168,86 172,96 170,104 L135,104 L95,104 Z" />
              <path d="M118,70 Q130,66 142,67 L138,73 L118,73 Z" />
              <line x1="118" y1="104" x2="115" y2="114" stroke="#172a45" strokeWidth="2.5" />
            </g>
            <polygon points="22,124 30,116 210,116 218,124 218,154 210,162 30,162 22,154" fill="#172a45" />
            <polygon points="26,126 32,120 208,120 214,126 214,152 208,158 32,158 26,152" fill="#f8fafc" />
            <polygon points="30,128 35,123 205,123 210,128 210,150 205,155 35,155 30,150" fill="#b43415" />
            <text
              x="120"
              y="148"
              fill="#f8fafc"
              fontFamily="Oswald, Impact, sans-serif"
              fontWeight="700"
              fontSize="27"
              letterSpacing="2.5"
              textAnchor="middle"
            >
              HONDATECH
            </text>
            <text x="120" y="174" fill="#f8fafc" fontFamily="Inter, sans-serif" fontWeight="800" fontSize="8.5" letterSpacing="1" textAnchor="middle">
              TWO WHEELER SCOOTER
            </text>
            <text x="120" y="185" fill="#f8fafc" fontFamily="Inter, sans-serif" fontWeight="800" fontSize="8.5" letterSpacing="1.2" textAnchor="middle">
              WORKSHOP
            </text>
            <text x="120" y="202" fill="#172a45" fontFamily="Pacifico, cursive, serif" fontSize="15" textAnchor="middle">
              Community
            </text>
            <rect x="92" y="205" width="56" height="2" fill="#172a45" />
          </svg>
        </div>
      )}
    </div>
  );
}
