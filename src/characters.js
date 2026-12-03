const STORAGE_CHAR_KEY = 'neon_dash_character_v1';
const STORAGE_PHOTO_KEY = 'neon_dash_custom_photo_v1';

export const CHARACTERS = [
  {
    id: 'runner',
    name: 'DEFAULT',
    primary: '#00f0ff',
    accent: '#ff2a85',
  },
  {
    id: 'photo',
    name: 'PHOTO',
    primary: '#00f0ff',
    accent: '#ff2a85',
  },
];

export class CharacterManager {
  constructor() {
    this.selectedId = localStorage.getItem(STORAGE_CHAR_KEY) || 'runner';
    this.customPhotoDataUrl = localStorage.getItem(STORAGE_PHOTO_KEY) || '';
    this.customImage = null;

    if (this.customPhotoDataUrl) {
      this._loadImage(this.customPhotoDataUrl);
    }
    if (this.selectedId !== 'runner' && this.selectedId !== 'photo') {
      this.selectedId = 'runner';
    }
    if (this.selectedId === 'photo' && !this.customPhotoDataUrl) {
      this.selectedId = 'runner';
    }
  }

  _loadImage(dataUrl) {
    const img = new Image();
    img.onload = () => {
      this.customImage = img;
    };
    img.src = dataUrl;
  }

  getSelectedId() {
    if (this.selectedId === 'photo' && !this.customPhotoDataUrl) {
      return 'runner';
    }
    return this.selectedId;
  }

  getSelectedCharacter() {
    const id = this.getSelectedId();
    return CHARACTERS.find((c) => c.id === id) || CHARACTERS[0];
  }

  hasCustomPhoto() {
    return Boolean(this.customPhotoDataUrl);
  }

  select(id) {
    if (id === 'photo' && !this.customPhotoDataUrl) return false;
    if (!CHARACTERS.some((c) => c.id === id)) return false;
    this.selectedId = id;
    localStorage.setItem(STORAGE_CHAR_KEY, id);
    return true;
  }

  setPhotoFromSource(source, sourceWidth, sourceHeight, mirror = false) {
    const size = 160;
    const offscreen = document.createElement('canvas');
    offscreen.width = size;
    offscreen.height = size;
    const ctx = offscreen.getContext('2d');

    const minSide = Math.min(sourceWidth, sourceHeight);
    const sx = (sourceWidth - minSide) * 0.5;
    const sy = (sourceHeight - minSide) * 0.5;

    ctx.save();
    if (mirror) {
      ctx.translate(size, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(source, sx, sy, minSide, minSide, 0, 0, size, size);
    ctx.restore();

    const dataUrl = offscreen.toDataURL('image/jpeg', 0.86);
    this.customPhotoDataUrl = dataUrl;
    localStorage.setItem(STORAGE_PHOTO_KEY, dataUrl);
    this._loadImage(dataUrl);
    this.select('photo');
    return dataUrl;
  }

  loadPhotoFromFile(file) {
    return new Promise((resolve, reject) => {
      if (!file || !file.type.startsWith('image/')) {
        reject(new Error('Invalid image file'));
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const url = this.setPhotoFromSource(img, img.naturalWidth, img.naturalHeight, false);
          resolve(url);
        };
        img.onerror = () => reject(new Error('Could not decode image'));
        img.src = String(reader.result);
      };
      reader.onerror = () => reject(new Error('Could not read file'));
      reader.readAsDataURL(file);
    });
  }
}
