import sys
from PIL import Image
out=sys.argv[1];fs=sys.argv[2:];W=int(__import__('os').environ.get('MW','640'))
ims=[Image.open(f).convert('RGB') for f in fs];ims=[i.resize((W,int(i.height*W/i.width))) for i in ims]
cols=2 if len(ims)>1 else 1;rows=(len(ims)+cols-1)//cols;h=max(i.height for i in ims)
o=Image.new('RGB',(cols*W+(cols-1)*6,rows*h+(rows-1)*6),'#ff00ff')
for k,i in enumerate(ims):o.paste(i,((k%cols)*(W+6),(k//cols)*(h+6)))
o.save(out)
