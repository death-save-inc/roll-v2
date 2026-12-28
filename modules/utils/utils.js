export const randomRange = (min, max) => {
  return Math.random() * (max - min) + min;
};

export const delayAndAWait = async (callback, time) => {
  await new Promise((resolve) => setTimeout(resolve, time));
  return callback();
};

export const waitForActionToFinish =(action)=>{
  return new Promise(async (resolve, _) => {
     action(resolve)
  })
}